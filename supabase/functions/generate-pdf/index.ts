import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { PDFDocument, rgb, StandardFonts, PageSizes, degrees } from "https://esm.sh/pdf-lib@1.17.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface CoverPageElement {
  id: string;
  type: string;
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  width: number; // percentage 0-100
  height?: number;
  visible: boolean;
  fontSize?: number;
  label?: string;
  textAlign?: 'left' | 'center' | 'right';
  color?: string; // HSL override
  fontWeight?: 'normal' | 'bold';
  customText?: string;
}

interface TemplatePreferences {
  version: string;
  theme: string;
  branding: {
    logoUrl?: string;
    companyName?: string;
    companyAddress?: string;
    companyPhone?: string;
    companyEmail?: string;
    companyWebsite?: string;
    primaryColor: string;
    secondaryColor: string;
    accentColor: string;
    fontFamily: string;
    logoHeight?: number;
  };
  layout: {
    pageSize: string;
    orientation: string;
    margins: { top: number; right: number; bottom: number; left: number };
    includeCoverPage: boolean;
    includeTableOfContents: boolean;
    includeExecutiveSummary: boolean;
    includeSignaturePage: boolean;
    showPageNumbers: boolean;
    showTenantInitials: boolean;
    showHeaderOnAllPages?: boolean;
    showFooterOnAllPages?: boolean;
    coverPageLayout?: { elements: CoverPageElement[] };
    pageLayouts?: Record<string, { elements: CoverPageElement[] }>;
    borderStyle?: string;
  };
  content: {
    imagesPerPage: number;
    imageSize: string;
    showImageCaptions: boolean;
    showImageTimestamps: boolean;
    showConditionBadges: boolean;
    showItemReferences: boolean;
    groupImagesBy: string;
    includeMeters: boolean;
    includeKeys: boolean;
    includeDeclarations: boolean;
    includeChecklist: boolean;
  };
  disclaimer?: {
    enabled: boolean;
    text: string;
  };
}

const DEFAULT_COVER_ELEMENTS: CoverPageElement[] = [
  { id: 'logo', type: 'logo', x: 25, y: 8, width: 40, visible: true, textAlign: 'left' },
  { id: 'contactDetails', type: 'contactDetails', x: 78, y: 18, width: 40, visible: true, fontSize: 0.7, textAlign: 'right' },
  { id: 'reportTitle', type: 'reportTitle', x: 30, y: 32, width: 55, visible: true, fontSize: 1.2, textAlign: 'left' },
  { id: 'propertyPhoto', type: 'propertyPhoto', x: 25, y: 50, width: 35, height: 22, visible: true },
  { id: 'address', type: 'address', x: 72, y: 50, width: 45, visible: true, fontSize: 0.9, textAlign: 'right' },
  { id: 'preparedBy', type: 'preparedBy', x: 22, y: 75, width: 40, visible: true, fontSize: 0.8, textAlign: 'left' },
  { id: 'date', type: 'date', x: 22, y: 82, width: 40, visible: true, fontSize: 0.8, textAlign: 'left' },
];

const DEFAULT_PREFERENCES: TemplatePreferences = {
  version: "1.0",
  theme: "professional",
  branding: {
    primaryColor: "222 47% 11%",
    secondaryColor: "0 0% 98%",
    accentColor: "217 91% 60%",
    fontFamily: "helvetica",
    logoHeight: 60
  },
  layout: {
    pageSize: "A4",
    orientation: "portrait",
    margins: { top: 50, right: 50, bottom: 70, left: 50 },
    includeCoverPage: true,
    includeTableOfContents: true,
    includeExecutiveSummary: true,
    includeSignaturePage: true,
    showPageNumbers: true,
    showTenantInitials: true,
    showHeaderOnAllPages: true,
    showFooterOnAllPages: true
  },
  content: {
    imagesPerPage: 4,
    imageSize: "medium",
    showImageCaptions: true,
    showImageTimestamps: true,
    showConditionBadges: true,
    showItemReferences: true,
    groupImagesBy: "room",
    includeMeters: true,
    includeKeys: true,
    includeDeclarations: true,
    includeChecklist: true
  },
  disclaimer: {
    enabled: true,
    text: "This inventory has been prepared as a true and accurate record of the contents and condition of the property at the time of inspection."
  }
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Missing authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const token = authHeader.replace('Bearer ', '');
    
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user }, error: authError } = await supabaseClient.auth.getUser(token);
    if (authError || !user) {
      console.error('Authentication error:', authError);
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { reportId, locale: requestLocale } = await req.json();
    const locale = requestLocale || 'en';
    console.log('Generate PDF - Report ID:', reportId, 'Locale:', locale);
    
    if (!reportId) {
      throw new Error('Report ID is required');
    }

    // Fetch comprehensive report data
    const { data: report, error: reportError } = await supabaseClient
      .from('reports')
      .select(`
        *,
        property:properties(*),
        template:templates(*),
        sections:report_sections(
          *,
          items:report_items(*)
        ),
        keys(*),
        meters(*),
        media:media!media_report_id_fkey(*),
        signatures(*),
        checklists:report_checklists(*)
      `)
      .eq('id', reportId)
      .single();

    if (reportError) {
      console.error('Error fetching report:', reportError);
      return new Response(
        JSON.stringify({ error: 'Report not found or access denied' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Verify user access
    const { data: userProfile } = await supabaseClient
      .from('profiles')
      .select('org_id, name')
      .eq('id', user.id)
      .single();

    let hasAccess = !!userProfile && userProfile.org_id === report.org_id;
    if (!hasAccess) {
      // Allow tenants assigned to this report (by user_id or email)
      const userEmail = (user.email || '').toLowerCase();
      const { data: assigned } = await supabaseClient
        .from('report_tenants')
        .select('id')
        .eq('report_id', reportId)
        .or(`tenant_user_id.eq.${user.id}${userEmail ? `,email.eq.${userEmail}` : ''}`)
        .maybeSingle();
      if (assigned) hasAccess = true;
    }
    if (!hasAccess) {
      // Or tenants linked to the property
      const { data: tp } = await supabaseClient
        .from('tenant_properties')
        .select('id')
        .eq('tenant_user_id', user.id)
        .eq('property_id', report.property_id)
        .eq('is_current', true)
        .maybeSingle();
      if (tp) hasAccess = true;
    }
    if (!hasAccess) {
      return new Response(
        JSON.stringify({ error: 'Access denied' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get organization info
    const { data: org } = await supabaseClient
      .from('organizations')
      .select('name, logo_url')
      .eq('id', report.org_id)
      .single();

    const preferences: TemplatePreferences = mergeDeep(
      DEFAULT_PREFERENCES,
      report.template?.json_schema?.preferences || {}
    );
    
    if (!preferences.branding.companyName && org?.name) {
      preferences.branding.companyName = org.name;
    }
    if (!preferences.branding.logoUrl && org?.logo_url) {
      preferences.branding.logoUrl = org.logo_url;
    }

    console.log('Using template theme:', preferences.theme, 'font:', preferences.branding.fontFamily);

    const clerkName = report.clerk_display_name?.trim() || userProfile.name;
    const pdfBytes = await generateProfessionalPDF(report, preferences, clerkName, locale);

    return new Response(pdfBytes as unknown as BodyInit, {
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="inspection-report-${report.report_number || reportId}.pdf"`,
      },
    });

  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('PDF generation error:', error);
    console.error('Error generating PDF:', errorMessage);
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

function mergeDeep(target: any, source: any): any {
  const output = { ...target };
  if (isObject(target) && isObject(source)) {
    Object.keys(source).forEach(key => {
      if (isObject(source[key])) {
        if (!(key in target)) {
          Object.assign(output, { [key]: source[key] });
        } else {
          output[key] = mergeDeep(target[key], source[key]);
        }
      } else {
        Object.assign(output, { [key]: source[key] });
      }
    });
  }
  return output;
}

function isObject(item: any): boolean {
  return item && typeof item === 'object' && !Array.isArray(item);
}

function hslToRgb(hslString: string): { r: number; g: number; b: number } {
  try {
    const parts = hslString.split(' ').map(p => parseFloat(p.replace('%', '')));
    const h = (parts[0] || 0) / 360;
    const s = (parts[1] || 0) / 100;
    const l = (parts[2] || 50) / 100;

    let r, g, b;
    if (s === 0) {
      r = g = b = l;
    } else {
      const hue2rgb = (p: number, q: number, t: number) => {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1/6) return p + (q - p) * 6 * t;
        if (t < 1/2) return q;
        if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
        return p;
      };
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = hue2rgb(p, q, h + 1/3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1/3);
    }
    
    return { r, g, b };
  } catch {
    return { r: 0.1, g: 0.1, b: 0.2 };
  }
}

// ============== i18n TRANSLATIONS ==============
const pdfTranslations: Record<string, Record<string, string>> = {
  en: {
    inventory: 'INVENTORY',
    report: 'REPORT',
    propertyAddress: 'Property Address',
    reportNumber: 'Report Number:',
    inspectionDate: 'Inspection Date:',
    reportType: 'Report Type:',
    clerkInspector: 'Clerk/Inspector:',
    tenancyStart: 'Tenancy Start:',
    propertyType: 'Property Type:',
    generatedBy: 'Generated by Propspect Pro',
    reportDate: 'Report Date:',
    disclaimerTitle: 'DISCLAIMER & DECLARATION',
    disclaimerText: 'This inventory has been prepared as a true and accurate record of the contents and condition of the property at the time of inspection.',
    importantNotice: 'Important Notice',
    purposeOfReport: 'Purpose of Report',
    purposeText1: 'This inventory report documents the condition and contents of the property at the specified date and time.',
    purposeText2: 'It serves as an official record for the landlord, tenant, and managing agent.',
    limitations: 'Limitations',
    limitation1: '• The inventory clerk is not qualified to comment on the structural integrity of the property.',
    limitation2: '• Electrical appliances have not been tested for safety or functionality.',
    limitation3: '• The report does not include assessment of areas that were inaccessible at the time of inspection.',
    limitation4: '• Furniture has not been moved to inspect hidden areas.',
    limitation5: '• Contents of cupboards, drawers, and storage areas may not be fully itemized.',
    conditionRatingGuide: 'Condition Rating Guide',
    ratingNew: 'NEW',
    ratingNewDesc: 'Brand new, unused condition',
    ratingGood: 'GOOD',
    ratingGoodDesc: 'Well maintained, minor wear consistent with normal use',
    ratingFair: 'FAIR',
    ratingFairDesc: 'Some wear and tear, may require minor attention',
    ratingPoor: 'POOR',
    ratingPoorDesc: 'Significant wear, damage, or requires repair/replacement',
    tableOfContents: 'TABLE OF CONTENTS',
    propertyOverview: 'PROPERTY OVERVIEW',
    address: 'Address',
    bedrooms: 'Bedrooms',
    bathrooms: 'Bathrooms',
    furnishing: 'Furnishing',
    residential: 'Residential',
    inspectionDetails: 'Inspection Details',
    status: 'Status',
    generalChecklist: 'GENERAL CHECKLIST',
    fireAlarmWorking: 'Fire Alarm Working',
    carbonMonoxideAlarm: 'Carbon Monoxide Alarm',
    smokeDetectorsCount: 'Smoke Detectors Count',
    electricityWorking: 'Electricity Working',
    waterWorking: 'Water Working',
    heatingWorking: 'Heating Working',
    cleaningRequired: 'Cleaning Required',
    petsPresent: 'Pets Present',
    petsAllowed: 'Pets Allowed',
    smokingAllowed: 'Smoking Allowed',
    odorPresent: 'Odor Present',
    yes: 'YES',
    no: 'NO',
    additionalNotes: 'Additional Notes',
    cleaning: 'Cleaning:',
    fireAlarm: 'Fire Alarm:',
    pets: 'Pets:',
    odor: 'Odor:',
    schedule: 'Schedule',
    continued: '(continued)',
    description: 'Description:',
    condition: 'Condition:',
    noItemsRecorded: 'No items recorded for this room.',
    photographs: 'Photographs',
    photographsContinued: 'Photographs (continued)',
    imageUnavailable: 'Image unavailable',
    keys: 'KEYS',
    descriptionCol: 'Description',
    quantity: 'Quantity',
    meterReadings: 'METER READINGS',
    type: 'Type',
    reading: 'Reading',
    unit: 'Unit',
    declarationSignatures: 'DECLARATION & SIGNATURES',
    landlordDeclarationTitle: 'Landlord/Agent Declaration',
    landlordDeclarationText: 'I confirm that this inventory is a true and accurate record of the contents and condition of the property at the commencement of this tenancy. I understand that this document may be used as evidence in the event of any dispute regarding the deposit.',
    landlordSignature: 'Landlord/Agent Signature:',
    date: 'Date:',
    name: 'Name:',
    tenantDeclarationTitle: 'Tenant Declaration',
    tenantDeclarationText: 'I confirm that I have inspected the property and this inventory accurately reflects its condition and contents at the start of my tenancy. I understand that I am responsible for reporting any discrepancies within 7 days.',
    tenantSignature: 'Tenant Signature:',
    clerkCertification: 'Clerk Certification',
    clerkCertificationText: 'I, {clerkName}, certify that I conducted this inventory inspection in person and that this report is an accurate representation of the property\'s condition and contents at the time of inspection.',
    clerkSignature: 'Clerk Signature:',
    tenantInitials: 'Tenant Initials: ____________',
    page: 'Page',
    checkIn: 'Check-In',
    checkOut: 'Check-Out',
    interim: 'Interim',
    snagging: 'Snagging',
    propertyManagement: 'Property Management',
  },
  de: {
    inventory: 'INVENTAR',
    report: 'BERICHT',
    propertyAddress: 'Immobilienadresse',
    reportNumber: 'Berichtsnummer:',
    inspectionDate: 'Inspektionsdatum:',
    reportType: 'Berichtstyp:',
    clerkInspector: 'Sachbearbeiter/Inspektor:',
    tenancyStart: 'Mietbeginn:',
    propertyType: 'Immobilientyp:',
    generatedBy: 'Erstellt von Propspect Pro',
    reportDate: 'Berichtsdatum:',
    disclaimerTitle: 'HAFTUNGSAUSSCHLUSS & ERKL\u00C4RUNG',
    disclaimerText: 'Dieses Inventar wurde als wahrheitsgem\u00E4\u00DFe und genaue Aufzeichnung des Inhalts und Zustands der Immobilie zum Zeitpunkt der Inspektion erstellt.',
    importantNotice: 'Wichtiger Hinweis',
    purposeOfReport: 'Zweck des Berichts',
    purposeText1: 'Dieser Inventarbericht dokumentiert den Zustand und Inhalt der Immobilie zum angegebenen Datum und Zeitpunkt.',
    purposeText2: 'Er dient als offizielles Dokument f\u00FCr den Vermieter, Mieter und die Hausverwaltung.',
    limitations: 'Einschr\u00E4nkungen',
    limitation1: '- Der Inventarverwalter ist nicht qualifiziert, die bauliche Integrit\u00E4t der Immobilie zu beurteilen.',
    limitation2: '- Elektrische Ger\u00E4te wurden nicht auf Sicherheit oder Funktionalit\u00E4t gepr\u00FCft.',
    limitation3: '- Der Bericht umfasst keine Bewertung von Bereichen, die zum Zeitpunkt der Inspektion nicht zug\u00E4nglich waren.',
    limitation4: '- M\u00F6bel wurden nicht bewegt, um verdeckte Bereiche zu inspizieren.',
    limitation5: '- Inhalte von Schr\u00E4nken, Schubladen und Lagerr\u00E4umen sind m\u00F6glicherweise nicht vollst\u00E4ndig aufgelistet.',
    conditionRatingGuide: 'Bewertungsleitfaden',
    ratingNew: 'NEU',
    ratingNewDesc: 'Fabrikneu, unbenutzter Zustand',
    ratingGood: 'GUT',
    ratingGoodDesc: 'Gut gepflegt, geringe Abnutzung bei normalem Gebrauch',
    ratingFair: 'BEFRIEDIGEND',
    ratingFairDesc: 'Einige Gebrauchsspuren, eventuell kleinere Aufmerksamkeit erforderlich',
    ratingPoor: 'MANGELHAFT',
    ratingPoorDesc: 'Erhebliche Abnutzung, Sch\u00E4den oder Reparatur/Ersatz erforderlich',
    tableOfContents: 'INHALTSVERZEICHNIS',
    propertyOverview: 'IMMOBILIEN\u00DCBERSICHT',
    address: 'Adresse',
    bedrooms: 'Schlafzimmer',
    bathrooms: 'Badezimmer',
    furnishing: 'M\u00F6blierung',
    residential: 'Wohngeb\u00E4ude',
    inspectionDetails: 'Inspektionsdetails',
    status: 'Status',
    generalChecklist: 'ALLGEMEINE CHECKLISTE',
    fireAlarmWorking: 'Feuermelder funktionsf\u00E4hig',
    carbonMonoxideAlarm: 'Kohlenmonoxidmelder',
    smokeDetectorsCount: 'Anzahl Rauchmelder',
    electricityWorking: 'Elektrizit\u00E4t funktionsf\u00E4hig',
    waterWorking: 'Wasser funktionsf\u00E4hig',
    heatingWorking: 'Heizung funktionsf\u00E4hig',
    cleaningRequired: 'Reinigung erforderlich',
    petsPresent: 'Haustiere vorhanden',
    petsAllowed: 'Haustiere erlaubt',
    smokingAllowed: 'Rauchen erlaubt',
    odorPresent: 'Geruch vorhanden',
    yes: 'JA',
    no: 'NEIN',
    additionalNotes: 'Zus\u00E4tzliche Anmerkungen',
    cleaning: 'Reinigung:',
    fireAlarm: 'Feuermelder:',
    pets: 'Haustiere:',
    odor: 'Geruch:',
    schedule: 'Raum',
    continued: '(Fortsetzung)',
    description: 'Beschreibung:',
    condition: 'Zustand:',
    noItemsRecorded: 'Keine Gegenst\u00E4nde f\u00FCr diesen Raum erfasst.',
    photographs: 'Fotos',
    photographsContinued: 'Fotos (Fortsetzung)',
    imageUnavailable: 'Bild nicht verf\u00FCgbar',
    keys: 'SCHL\u00DCSSEL',
    descriptionCol: 'Beschreibung',
    quantity: 'Menge',
    meterReadings: 'Z\u00C4HLERST\u00C4NDE',
    type: 'Typ',
    reading: 'Ablesung',
    unit: 'Einheit',
    declarationSignatures: 'ERKL\u00C4RUNG & UNTERSCHRIFTEN',
    landlordDeclarationTitle: 'Erkl\u00E4rung des Vermieters/Vertreters',
    landlordDeclarationText: 'Ich best\u00E4tige, dass dieses Inventar eine wahrheitsgetreue und genaue Aufzeichnung des Inhalts und Zustands der Immobilie zu Beginn dieses Mietverh\u00E4ltnisses ist. Ich verstehe, dass dieses Dokument im Falle eines Streits \u00FCber die Kaution als Beweismittel verwendet werden kann.',
    landlordSignature: 'Unterschrift Vermieter/Vertreter:',
    date: 'Datum:',
    name: 'Name:',
    tenantDeclarationTitle: 'Erkl\u00E4rung des Mieters',
    tenantDeclarationText: 'Ich best\u00E4tige, dass ich die Immobilie inspiziert habe und dieses Inventar den Zustand und Inhalt zu Beginn meines Mietverh\u00E4ltnisses korrekt wiedergibt. Ich verstehe, dass ich verpflichtet bin, Abweichungen innerhalb von 7 Tagen zu melden.',
    tenantSignature: 'Unterschrift Mieter:',
    clerkCertification: 'Bescheinigung des Sachbearbeiters',
    clerkCertificationText: 'Ich, {clerkName}, best\u00E4tige, dass ich diese Inventarinspektion pers\u00F6nlich durchgef\u00FChrt habe und dass dieser Bericht eine genaue Darstellung des Zustands und Inhalts der Immobilie zum Zeitpunkt der Inspektion ist.',
    clerkSignature: 'Unterschrift Sachbearbeiter:',
    tenantInitials: 'Initialen Mieter: ____________',
    page: 'Seite',
    checkIn: 'Einzug',
    checkOut: 'Auszug',
    interim: 'Zwischenpr\u00FCfung',
    snagging: 'M\u00E4ngelbericht',
    propertyManagement: 'Hausverwaltung',
  }
};

function getTranslations(locale: string): Record<string, string> {
  return pdfTranslations[locale] || pdfTranslations['en'];
}

function getReportType(type: string, t: Record<string, string>): string {
  const types: Record<string, string> = {
    'check_in': t.checkIn,
    'check_out': t.checkOut,
    'interim': t.interim,
    'snagging': t.snagging
  };
  return types[type] || type;
}

function getDateLocale(locale: string): string {
  return locale === 'de' ? 'de-DE' : 'en-GB';
}

function getPropertyAddress(property: any): string {
  if (!property) return 'Property Address';
  const parts = [
    property.address_line1,
    property.address_line2,
    property.city,
    property.postcode
  ].filter(Boolean);
  return parts.join(', ');
}

function formatDate(dateString: string | null, dateLocale = 'en-GB'): string {
  if (!dateString) return 'N/A';
  try {
    return new Date(dateString).toLocaleDateString(dateLocale, {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  } catch {
    return dateString;
  }
}

function getConditionColor(condition: string | null): { r: number; g: number; b: number } {
  const colors: Record<string, { r: number; g: number; b: number }> = {
    'new': { r: 0.2, g: 0.6, b: 0.2 },
    'good': { r: 0.3, g: 0.7, b: 0.3 },
    'fair': { r: 0.9, g: 0.6, b: 0.1 },
    'poor': { r: 0.8, g: 0.2, b: 0.2 }
  };
  return colors[condition?.toLowerCase() || ''] || { r: 0.5, g: 0.5, b: 0.5 };
}

// Max bytes per individual image - 5MB safety cap
const MAX_SINGLE_IMAGE_BYTES = 5_000_000;
const MAX_TOTAL_IMAGE_BYTES = 60_000_000;
let totalImageBytesUsed = 0;

// Per-request cache so the same URL is never downloaded twice (rooms + leftovers).
const imageCache = new Map<string, Promise<Uint8Array | null>>();

function fetchImageAsBytes(url: string): Promise<Uint8Array | null> {
  const cached = imageCache.get(url);
  if (cached) return cached;
  const p = fetchImageAsBytesUncached(url);
  imageCache.set(url, p);
  return p;
}

/** Warm the cache with parallel downloads so the sequential render loop doesn't wait on network. */
async function prefetchImages(urls: string[], concurrency = 8): Promise<void> {
  const queue = [...new Set(urls.filter(Boolean))];
  let i = 0;
  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    while (i < queue.length) {
      const url = queue[i++];
      try { await fetchImageAsBytes(url); } catch { /* ignore */ }
    }
  });
  await Promise.all(workers);
}

async function fetchImageAsBytesUncached(url: string): Promise<Uint8Array | null> {

  try {
    if (totalImageBytesUsed >= MAX_TOTAL_IMAGE_BYTES) {
      console.log(`Image budget exhausted (${(totalImageBytesUsed / 1024 / 1024).toFixed(1)}MB used), skipping: ${url.slice(-40)}`);
      return null;
    }
    let arrayBuffer: ArrayBuffer | null = null;
    const response = await fetch(url);
    if (response.ok) {
      arrayBuffer = await response.arrayBuffer();
    } else {
      // Fallback: if the URL points at a Supabase storage object (e.g. private bucket),
      // download it via the service role.
      try {
        const m = url.match(/\/storage\/v1\/object\/(?:public|sign)\/([^/]+)\/(.+?)(?:\?|$)/);
        if (m) {
          const bucket = m[1];
          const path = decodeURIComponent(m[2]);
          const admin = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
          );
          const { data: blob, error } = await admin.storage.from(bucket).download(path);
          if (!error && blob) {
            arrayBuffer = await blob.arrayBuffer();
          }
        }
      } catch (e) {
        console.error('Storage fallback failed:', e);
      }
      if (!arrayBuffer) return null;
    }
    console.log(`Fetched image: ${(arrayBuffer.byteLength / 1024).toFixed(0)}KB - ${url.slice(-50)}`);
    if (arrayBuffer.byteLength > MAX_SINGLE_IMAGE_BYTES) {
      console.log(`Skipping oversized image (${(arrayBuffer.byteLength / 1024 / 1024).toFixed(1)}MB): ${url.slice(-40)}`);
      return null;
    }
    totalImageBytesUsed += arrayBuffer.byteLength;
    return new Uint8Array(arrayBuffer);
  } catch (error) {
    console.error('Error fetching image:', error);
    return null;
  }
}

function drawImageWithSavedRotation(
  page: any,
  image: any,
  boxX: number,
  boxY: number,
  boxWidth: number,
  boxHeight: number,
  savedRotation: number,
) {
  const rotation = ((savedRotation % 360) + 360) % 360;
  const swapsAxes = rotation === 90 || rotation === 270;
  const visualWidth = swapsAxes ? image.height : image.width;
  const visualHeight = swapsAxes ? image.width : image.height;
  const scale = Math.min(boxWidth / visualWidth, boxHeight / visualHeight);
  const fittedWidth = visualWidth * scale;
  const fittedHeight = visualHeight * scale;
  const left = boxX + (boxWidth - fittedWidth) / 2;
  const bottom = boxY + (boxHeight - fittedHeight) / 2;

  if (rotation === 90) {
    page.drawImage(image, { x: left, y: bottom + fittedHeight, width: fittedHeight, height: fittedWidth, rotate: degrees(-90) });
  } else if (rotation === 180) {
    page.drawImage(image, { x: left + fittedWidth, y: bottom + fittedHeight, width: fittedWidth, height: fittedHeight, rotate: degrees(180) });
  } else if (rotation === 270) {
    page.drawImage(image, { x: left + fittedWidth, y: bottom, width: fittedHeight, height: fittedWidth, rotate: degrees(90) });
  } else {
    page.drawImage(image, { x: left, y: bottom, width: fittedWidth, height: fittedHeight });
  }
}

function detectImageFormat(bytes: Uint8Array): 'jpeg' | 'png' | 'unknown' {
  if (bytes[0] === 0xFF && bytes[1] === 0xD8) return 'jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return 'png';
  return 'unknown';
}

function parseImageDimensions(bytes: Uint8Array, format: 'jpeg' | 'png' | 'unknown'): { width: number; height: number } | null {
  try {
    if (format === 'png') {
      if (bytes.length < 24) return null;
      const width = (bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19];
      const height = (bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23];
      if (width > 0 && height > 0 && width < 20000 && height < 20000) return { width, height };
    }
    if (format === 'jpeg') {
      let i = 2;
      while (i < bytes.length - 9) {
        if (bytes[i] !== 0xFF) { i++; continue; }
        const marker = bytes[i + 1];
        if ((marker >= 0xC0 && marker <= 0xCF) && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC) {
          const height = (bytes[i + 5] << 8) | bytes[i + 6];
          const width = (bytes[i + 7] << 8) | bytes[i + 8];
          if (width > 0 && height > 0 && width < 20000 && height < 20000) return { width, height };
        }
        const segLen = (bytes[i + 2] << 8) | bytes[i + 3];
        i += 2 + segLen;
      }
    }
  } catch (e) {
    console.log('Failed to parse image dimensions:', e);
  }
  return null;
}

// Get the image size dimensions based on content preferences
function getImageSlotSize(imageSize: string, imagesPerPage: number, contentWidth: number): { slotW: number; slotH: number; imagesPerRow: number } {
  // Determine grid based on imagesPerPage
  let imagesPerRow = 2;
  if (imagesPerPage <= 1) imagesPerRow = 1;
  else if (imagesPerPage <= 2) imagesPerRow = 1;
  else if (imagesPerPage <= 4) imagesPerRow = 2;
  else imagesPerRow = 3;

  const gap = 10;
  const slotW = (contentWidth - (imagesPerRow - 1) * gap) / imagesPerRow;

  // Size multiplier
  let heightMultiplier = 1.0;
  if (imageSize === 'small') heightMultiplier = 0.7;
  else if (imageSize === 'large') heightMultiplier = 1.4;

  const baseHeight = imagesPerRow === 1 ? 200 : imagesPerRow === 2 ? 140 : 110;
  const slotH = baseHeight * heightMultiplier;

  return { slotW, slotH: Math.round(slotH), imagesPerRow };
}

async function generateProfessionalPDF(
  report: any,
  prefs: TemplatePreferences,
  clerkName: string,
  locale: string = 'en'
): Promise<Uint8Array> {
  const t = getTranslations(locale);
  totalImageBytesUsed = 0;
  imageCache.clear();

  const dateLocale = getDateLocale(locale);
  const pdfDoc = await PDFDocument.create();
  
  // Load fonts based on preference
  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const timesRoman = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const timesBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const courier = await pdfDoc.embedFont(StandardFonts.Courier);
  const courierBold = await pdfDoc.embedFont(StandardFonts.CourierBold);

  // Select fonts based on template preference
  let bodyFont = helvetica;
  let boldFont = helveticaBold;
  const fontFamily = prefs.branding.fontFamily || 'helvetica';
  if (fontFamily === 'times' || fontFamily === 'georgia') {
    bodyFont = timesRoman;
    boldFont = timesBold;
  } else if (fontFamily === 'courier') {
    bodyFont = courier;
    boldFont = courierBold;
  }
  // For 'arial', 'roboto', 'helvetica' - use helvetica (closest available in PDF standard fonts)

  const pageSize = prefs.layout.pageSize === 'A4' ? PageSizes.A4 : PageSizes.Letter;
  const [pageWidth, pageHeight] = pageSize;
  const margins = prefs.layout.margins;
  const contentWidth = pageWidth - margins.left - margins.right;
  
  const colors = {
    primary: hslToRgb(prefs.branding.primaryColor),
    secondary: hslToRgb(prefs.branding.secondaryColor),
    accent: hslToRgb(prefs.branding.accentColor),
    text: { r: 0.2, g: 0.2, b: 0.2 },
    lightGray: { r: 0.95, g: 0.95, b: 0.95 },
    mediumGray: { r: 0.8, g: 0.8, b: 0.8 },
    darkGray: { r: 0.4, g: 0.4, b: 0.4 },
    white: { r: 1, g: 1, b: 1 }
  };

  // Determine border style from layout preferences or theme
  const theme = prefs.theme || 'professional';
  const borderStyle = prefs.layout.borderStyle || 'none';
  const isFramedTheme = borderStyle !== 'none' || ['emphasis', 'corporate', 'executive'].includes(theme);

  let pageCount = 0;
  const tocEntries: { title: string; page: number; level: number }[] = [];
  let tocPageIndex = -1;

  const addPage = () => {
    const page = pdfDoc.addPage(pageSize);
    pageCount++;
    return page;
  };

  const drawText = (
    page: any, text: string, x: number, y: number,
    options: { font?: any; size?: number; color?: { r: number; g: number; b: number }; maxWidth?: number } = {}
  ) => {
    const font = options.font || bodyFont;
    const size = options.size || 10;
    const color = options.color || colors.text;
    page.drawText(text || '', { x, y, size, font, color: rgb(color.r, color.g, color.b), maxWidth: options.maxWidth });
  };

  const drawCenteredText = (
    page: any, text: string, centerX: number, y: number,
    options: { font?: any; size?: number; color?: { r: number; g: number; b: number } } = {}
  ) => {
    const font = options.font || bodyFont;
    const size = options.size || 10;
    const color = options.color || colors.text;
    const textWidth = font.widthOfTextAtSize(text || '', size);
    page.drawText(text || '', { x: centerX - textWidth / 2, y, size, font, color: rgb(color.r, color.g, color.b) });
  };

  const drawRect = (page: any, x: number, y: number, width: number, height: number, color: { r: number; g: number; b: number }) => {
    page.drawRectangle({ x, y, width, height, color: rgb(color.r, color.g, color.b) });
  };

  const drawLine = (page: any, x1: number, y1: number, x2: number, y2: number, color: { r: number; g: number; b: number }, thickness = 1) => {
    page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, color: rgb(color.r, color.g, color.b), thickness });
  };

  const drawRectOutline = (page: any, x: number, y: number, width: number, height: number, color: { r: number; g: number; b: number }, thickness = 2) => {
    drawLine(page, x, y, x + width, y, color, thickness);
    drawLine(page, x + width, y, x + width, y + height, color, thickness);
    drawLine(page, x + width, y + height, x, y + height, color, thickness);
    drawLine(page, x, y + height, x, y, color, thickness);
  };

  // Helper: draw text with alignment within a bounding box
  const drawAlignedText = (
    page: any, text: string, elCenterX: number, elWidth: number, y: number,
    options: { font?: any; size?: number; color?: { r: number; g: number; b: number }; textAlign?: string; maxWidth?: number } = {}
  ) => {
    const font = options.font || bodyFont;
    const size = options.size || 10;
    const color = options.color || colors.text;
    const align = options.textAlign || 'center';
    const textWidth = font.widthOfTextAtSize(text || '', size);
    const halfW = elWidth / 2;
    let x: number;
    if (align === 'left') {
      x = elCenterX - halfW;
    } else if (align === 'right') {
      x = elCenterX + halfW - textWidth;
    } else {
      x = elCenterX - textWidth / 2;
    }
    page.drawText(text || '', { x, y, size, font, color: rgb(color.r, color.g, color.b), maxWidth: options.maxWidth });
  };

  // Helper: resolve element color from HSL override or fallback
  const resolveElColor = (el: CoverPageElement, fallback: { r: number; g: number; b: number }): { r: number; g: number; b: number } => {
    if (el.color) return hslToRgb(el.color);
    return fallback;
  };

  // Helper: resolve font for element
  const resolveElFont = (el: CoverPageElement) => {
    return (el.fontWeight === 'bold') ? boldFont : bodyFont;
  };

  const showHeader = prefs.layout.showHeaderOnAllPages !== false;
  const showFooter = prefs.layout.showFooterOnAllPages !== false;

  const addPageFooter = (page: any, pageNum: number) => {
    if (!showFooter) return;
    const footerY = 30;
    drawLine(page, margins.left, footerY + 15, pageWidth - margins.right, footerY + 15, colors.mediumGray, 0.5);
    if (prefs.layout.showPageNumbers) {
      drawText(page, `${t.page} ${pageNum}`, margins.left, footerY, { size: 8, color: colors.darkGray });
    }
    const address = getPropertyAddress(report.property);
    drawText(page, address, pageWidth / 2 - 100, footerY, { size: 7, color: colors.darkGray, maxWidth: 200 });
    if (prefs.layout.showTenantInitials) {
      drawText(page, t.tenantInitials, pageWidth - margins.right - 140, footerY, { size: 8, color: colors.darkGray });
    }
  };

  const addPageHeader = (page: any) => {
    if (!showHeader) return;
    const headerY = pageHeight - 35;
    drawLine(page, margins.left, headerY - 5, pageWidth - margins.right, headerY - 5, colors.accent, 2);
    if (prefs.branding.companyName) {
      drawText(page, prefs.branding.companyName, margins.left, headerY, { size: 9, color: colors.darkGray });
    }
    drawText(page, `${getReportType(report.type, t)} ${t.report}`, pageWidth - margins.right - 120, headerY, { size: 9, color: colors.darkGray });
  };

  // Content start Y: ensure content never overlaps with the header
  // Header occupies pageHeight-35 down to pageHeight-45, so content must start below that
  const contentTopY = showHeader 
    ? Math.min(pageHeight - margins.top - 30, pageHeight - 60)
    : pageHeight - margins.top - 30;
  const contentContinueY = showHeader
    ? Math.min(pageHeight - margins.top - 50, pageHeight - 60)
    : pageHeight - margins.top - 50;

  // ============== COVER PAGE ==============
  if (prefs.layout.includeCoverPage) {
    const coverPage = addPage();
    
    // Get cover page elements from layout preferences
    const coverElements: CoverPageElement[] = 
      prefs.layout.coverPageLayout?.elements ||
      prefs.layout.pageLayouts?.cover?.elements ||
      DEFAULT_COVER_ELEMENTS;

    const centerX = pageWidth / 2;
    const logoMaxHeight = prefs.branding.logoHeight || 60;

    // Draw border based on borderStyle preference
    const activeBorder = borderStyle !== 'none' ? borderStyle : (isFramedTheme ? 'boldFrame' : 'none');
    
    if (activeBorder === 'filigree') {
      const fm = 20;
      drawRectOutline(coverPage, fm, fm, pageWidth - fm * 2, pageHeight - fm * 2, colors.primary, 1.5);
      // Corner flourishes - draw L-shaped curves at each corner
      const cs = 30;
      const corners = [
        { x: fm, y: pageHeight - fm }, // top-left
        { x: pageWidth - fm, y: pageHeight - fm }, // top-right
        { x: pageWidth - fm, y: fm }, // bottom-right
        { x: fm, y: fm }, // bottom-left
      ];
      corners.forEach(c => {
        // Small accent dot at corner
        coverPage.drawCircle({ x: c.x, y: c.y, size: 3, color: rgb(colors.accent.r, colors.accent.g, colors.accent.b) });
      });
      // Decorative inner lines near corners
      drawLine(coverPage, fm, pageHeight - fm - cs, fm + cs, pageHeight - fm, colors.accent, 1);
      drawLine(coverPage, pageWidth - fm, pageHeight - fm - cs, pageWidth - fm - cs, pageHeight - fm, colors.accent, 1);
      drawLine(coverPage, pageWidth - fm, fm + cs, pageWidth - fm - cs, fm, colors.accent, 1);
      drawLine(coverPage, fm, fm + cs, fm + cs, fm, colors.accent, 1);
    } else if (activeBorder === 'cornerAccent') {
      const cm = 20;
      const cl = 40;
      const lw = 3;
      // Top-left corner bracket
      drawLine(coverPage, cm, pageHeight - cm, cm, pageHeight - cm - cl, colors.primary, lw);
      drawLine(coverPage, cm, pageHeight - cm, cm + cl, pageHeight - cm, colors.primary, lw);
      // Top-right
      drawLine(coverPage, pageWidth - cm, pageHeight - cm, pageWidth - cm, pageHeight - cm - cl, colors.primary, lw);
      drawLine(coverPage, pageWidth - cm, pageHeight - cm, pageWidth - cm - cl, pageHeight - cm, colors.primary, lw);
      // Bottom-right
      drawLine(coverPage, pageWidth - cm, cm, pageWidth - cm, cm + cl, colors.primary, lw);
      drawLine(coverPage, pageWidth - cm, cm, pageWidth - cm - cl, cm, colors.primary, lw);
      // Bottom-left
      drawLine(coverPage, cm, cm, cm, cm + cl, colors.primary, lw);
      drawLine(coverPage, cm, cm, cm + cl, cm, colors.primary, lw);
      // Light inner rule
      const im = 28;
      drawRectOutline(coverPage, im, im, pageWidth - im * 2, pageHeight - im * 2, colors.primary, 0.3);
    } else if (activeBorder === 'tiledMosaic') {
      const fm = 15;
      drawRectOutline(coverPage, fm, fm, pageWidth - fm * 2, pageHeight - fm * 2, colors.primary, 2.5);
      const im = 22;
      drawRectOutline(coverPage, im, im, pageWidth - im * 2, pageHeight - im * 2, colors.primary, 0.5);
      // Top decorative stripe
      const stripeY = pageHeight - fm - 5;
      const stripeH = 4;
      const tileW = 8;
      for (let tx = fm + 2; tx < pageWidth - fm - tileW; tx += tileW * 2) {
        drawRect(coverPage, tx, stripeY, tileW, stripeH, { r: colors.accent.r, g: colors.accent.g, b: colors.accent.b });
      }
      // Bottom stripe
      for (let tx = fm + 2; tx < pageWidth - fm - tileW; tx += tileW * 2) {
        drawRect(coverPage, tx, fm + 1, tileW, stripeH, { r: colors.accent.r, g: colors.accent.g, b: colors.accent.b });
      }
    } else if (activeBorder === 'boldFrame') {
      const fm = 20;
      drawRectOutline(coverPage, fm, fm, pageWidth - fm * 2, pageHeight - fm * 2, colors.primary, 4);
      const im = fm + 8;
      drawRectOutline(coverPage, im, im, pageWidth - im * 2, pageHeight - im * 2, colors.accent, 1);
      if (theme === 'executive') {
        drawRect(coverPage, 0, 0, pageWidth, pageHeight, { r: 0.95, g: 0.94, b: 0.92 });
        drawRectOutline(coverPage, fm, fm, pageWidth - fm * 2, pageHeight - fm * 2, colors.primary, 4);
        drawRectOutline(coverPage, im, im, pageWidth - im * 2, pageHeight - im * 2, colors.accent, 1);
      }
    } else if (activeBorder === 'swooshWave') {
      const fm = 20;
      drawRectOutline(coverPage, fm, fm, pageWidth - fm * 2, pageHeight - fm * 2, colors.primary, 2);
      // Draw smooth wave shapes at bottom-right using SVG paths
      // The editor SVG uses viewBox="0 0 200 150" placed at bottom-right, 45% width, 35% height
      const waveW = pageWidth * 0.45;
      const waveH = pageHeight * 0.35;
      // Scale factors from SVG viewBox (200x150) to PDF coordinates
      const sx = waveW / 200;
      const sy = waveH / 150;
      // Origin: bottom-right corner of the page, but SVG y=0 is top so we need to flip
      // drawSvgPath origin is (x, y) where path coords are added. SVG y increases downward, PDF y increases upward.
      // pdf-lib's drawSvgPath auto-flips y. Origin (x,y) is the start point in PDF coords.
      const ox = pageWidth - waveW;
      const oy = waveH; // bottom of wave area in PDF coords (y=0 is page bottom)
      
      // Wave 1: largest, accent color with opacity
      // SVG: M200,150 L200,40 Q180,60 140,70 Q80,85 60,100 Q30,120 0,150 Z
      const path1 = `M ${200*sx},${150*sy} L ${200*sx},${40*sy} Q ${180*sx},${60*sy} ${140*sx},${70*sy} Q ${80*sx},${85*sy} ${60*sx},${100*sy} Q ${30*sx},${120*sy} ${0*sx},${150*sy} Z`;
      coverPage.drawSvgPath(path1, {
        x: ox, y: oy,
        color: rgb(colors.accent.r, colors.accent.g, colors.accent.b),
        opacity: 0.5,
        borderWidth: 0,
      });
      
      // Wave 2: medium, primary color
      // SVG: M200,150 L200,70 Q170,85 130,95 Q70,110 40,130 Q20,140 0,150 Z
      const path2 = `M ${200*sx},${150*sy} L ${200*sx},${70*sy} Q ${170*sx},${85*sy} ${130*sx},${95*sy} Q ${70*sx},${110*sy} ${40*sx},${130*sy} Q ${20*sx},${140*sy} ${0*sx},${150*sy} Z`;
      coverPage.drawSvgPath(path2, {
        x: ox, y: oy,
        color: rgb(colors.primary.r, colors.primary.g, colors.primary.b),
        opacity: 0.4,
        borderWidth: 0,
      });
      
      // Wave 3: smallest, primary color
      // SVG: M200,150 L200,100 Q180,110 150,118 Q100,130 60,140 Q30,148 0,150 Z
      const path3 = `M ${200*sx},${150*sy} L ${200*sx},${100*sy} Q ${180*sx},${110*sy} ${150*sx},${118*sy} Q ${100*sx},${130*sy} ${60*sx},${140*sy} Q ${30*sx},${148*sy} ${0*sx},${150*sy} Z`;
      coverPage.drawSvgPath(path3, {
        x: ox, y: oy,
        color: rgb(colors.primary.r, colors.primary.g, colors.primary.b),
        opacity: 0.2,
        borderWidth: 0,
      });
    } else if (activeBorder !== 'none') {
      // Fallback for framed themes without explicit borderStyle
      const frameMargin = 25;
      drawRectOutline(coverPage, frameMargin, frameMargin, pageWidth - frameMargin * 2, pageHeight - frameMargin * 2, colors.primary, 3);
      drawRectOutline(coverPage, frameMargin + 5, frameMargin + 5, pageWidth - (frameMargin + 5) * 2, pageHeight - (frameMargin + 5) * 2, colors.accent, 1);
    } else {
      // Non-framed themes: top accent bar
      drawRect(coverPage, 0, pageHeight - 8, pageWidth, 8, colors.accent);
    }

    // Embed logo once, reuse for element rendering
    let logoImage: any = null;
    let logoDims = { width: 0, height: 0 };
    if (prefs.branding.logoUrl) {
      try {
        const logoBytes = await fetchImageAsBytes(prefs.branding.logoUrl);
        if (logoBytes) {
          const fmt = detectImageFormat(logoBytes);
          if (fmt === 'png') {
            logoImage = await pdfDoc.embedPng(logoBytes);
          } else if (fmt === 'jpeg') {
            logoImage = await pdfDoc.embedJpg(logoBytes);
          } else {
            try { logoImage = await pdfDoc.embedJpg(logoBytes); } catch { logoImage = await pdfDoc.embedPng(logoBytes); }
          }
          if (logoImage) {
            const aspectRatio = logoImage.width / logoImage.height;
            let h = Math.min(logoMaxHeight, logoImage.height);
            let w = h * aspectRatio;
            const maxW = 200;
            if (w > maxW) { w = maxW; h = w / aspectRatio; }
            logoDims = { width: w, height: h };
          }
        }
      } catch (e) {
        console.error('Error loading logo:', e);
      }
    }

    // Render each cover element based on its position
    for (const el of coverElements) {
      if (!el.visible) continue;

      // Convert percentage positions to PDF coordinates
      // el.x, el.y = CENTER of element box (same as builder)
      // In builder, content renders from the TOP of the element box
      // Element box top = el.y - (el.height || 8) / 2 percent from page top
      const elCenterX = (el.x / 100) * pageWidth;
      const elDefaultHeight = el.height || 8;
      // elTopY = PDF y-coordinate of the TOP of the element box
      const elTopY = pageHeight - ((el.y - elDefaultHeight / 2) / 100) * pageHeight;
      // elCenterY = PDF y-coordinate of the CENTER (used for vertically-centered content like images)
      const elCenterY = pageHeight - (el.y / 100) * pageHeight;
      const elWidth = (el.width / 100) * pageWidth;
      const baseFontSize = el.fontSize || 1;
      const elColor = resolveElColor(el, colors.primary);
      const elFont = resolveElFont(el);
      const align = el.textAlign || 'center';

      switch (el.type) {
        case 'logo': {
          if (logoImage) {
            let drawX: number;
            if (align === 'left') drawX = elCenterX - elWidth / 2;
            else if (align === 'right') drawX = elCenterX + elWidth / 2 - logoDims.width;
            else drawX = elCenterX - logoDims.width / 2;
            // Position logo from the top of the element box
            const drawY = elTopY - logoDims.height;
            coverPage.drawImage(logoImage, { x: drawX, y: drawY, width: logoDims.width, height: logoDims.height });
          } else if (prefs.branding.companyName) {
            const fontSize = 16 * baseFontSize;
            drawAlignedText(coverPage, prefs.branding.companyName, elCenterX, elWidth, elTopY - fontSize, {
              font: boldFont, size: fontSize, color: elColor, textAlign: align
            });
          }
          break;
        }
        case 'companyName': {
          const name = el.customText || prefs.branding.companyName || t.propertyManagement;
          const nameSize = 16 * baseFontSize;
          drawAlignedText(coverPage, name, elCenterX, elWidth, elTopY - nameSize, {
            font: boldFont, size: nameSize, color: elColor, textAlign: align
          });
          let detailY = elTopY - nameSize - 18 * baseFontSize;
          const detailSize = Math.round(8 * baseFontSize);
          if (prefs.branding.companyPhone) {
            drawAlignedText(coverPage, `Tel: ${prefs.branding.companyPhone}`, elCenterX, elWidth, detailY, { size: detailSize, color: colors.darkGray, textAlign: align });
            detailY -= 12;
          }
          if (prefs.branding.companyEmail) {
            drawAlignedText(coverPage, prefs.branding.companyEmail, elCenterX, elWidth, detailY, { size: detailSize, color: colors.darkGray, textAlign: align });
            detailY -= 12;
          }
          if (prefs.branding.companyWebsite) {
            drawAlignedText(coverPage, prefs.branding.companyWebsite, elCenterX, elWidth, detailY, { size: detailSize, color: colors.darkGray, textAlign: align });
          }
          break;
        }
        case 'contactDetails': {
          const detailSize = Math.round(9 * baseFontSize);
          let detailY = elTopY - detailSize;
          const phone = prefs.branding.companyPhone;
          const email = prefs.branding.companyEmail;
          const website = prefs.branding.companyWebsite;
          if (phone) { drawAlignedText(coverPage, `t: ${phone}`, elCenterX, elWidth, detailY, { size: detailSize, color: elColor, textAlign: align }); detailY -= detailSize + 4; }
          if (email) { drawAlignedText(coverPage, email, elCenterX, elWidth, detailY, { size: detailSize, color: elColor, textAlign: align }); detailY -= detailSize + 4; }
          if (website) { drawAlignedText(coverPage, website, elCenterX, elWidth, detailY, { size: detailSize, color: elColor, textAlign: align }); }
          break;
        }
        case 'reportTitle': {
          const titleText = el.customText || `Inventory & ${getReportType(report.type, t)} Report`;
          const titleSize = Math.round(20 * baseFontSize);
          drawAlignedText(coverPage, titleText, elCenterX, elWidth, elTopY - titleSize, {
            font: boldFont, size: titleSize, color: elColor, textAlign: align
          });
          break;
        }
        case 'divider': {
          const divColor = el.color ? hslToRgb(el.color) : colors.accent;
          // Divider at vertical center of element
          drawLine(coverPage, elCenterX - elWidth / 2, elCenterY, elCenterX + elWidth / 2, elCenterY, divColor, 3);
          break;
        }
        case 'propertyPhoto': {
          const phW = elWidth;
          const phH = el.height ? (el.height / 100) * pageHeight : 120;
          const phX = elCenterX - phW / 2;
          const phY = elCenterY - phH / 2;

          // Prefer the report's explicitly selected cover picture, then retain
          // the existing automatic fallback so a missing image never blanks the cover.
          let photoEmbedded = false;
          if (report.media && report.media.length > 0) {
            const imageMedia = report.media.filter((m: any) => m.type === 'image' && m.url);
            const selectedPhoto = imageMedia.find((m: any) => m.id === report.cover_media_id);
            const automaticPhoto = imageMedia.find((m: any) => !m.item_id) || imageMedia[0];
            const photoCandidates = [selectedPhoto, automaticPhoto]
              .filter((photo, index, candidates) => photo && candidates.findIndex(candidate => candidate?.id === photo.id) === index);

            for (const photo of photoCandidates) {
              try {
                const photoBytes = await fetchImageAsBytes(photo.url);
                if (photoBytes) {
                  const fmt = detectImageFormat(photoBytes);
                  let photoImage: any = null;
                  if (fmt === 'png') photoImage = await pdfDoc.embedPng(photoBytes);
                  else if (fmt === 'jpeg') photoImage = await pdfDoc.embedJpg(photoBytes);
                  else { try { photoImage = await pdfDoc.embedJpg(photoBytes); } catch { photoImage = await pdfDoc.embedPng(photoBytes); } }
                  
                  if (photoImage) {
                    drawImageWithSavedRotation(coverPage, photoImage, phX, phY, phW, phH, photo.annotations_json?.rotation || 0);
                    // Draw border around the image
                    drawRectOutline(coverPage, phX, phY, phW, phH, colors.mediumGray, 0.5);
                    photoEmbedded = true;
                    break;
                  }
                }
              } catch (e) {
                console.error('Error embedding property photo:', e);
              }
            }
          }

          // Fallback: gray placeholder if no photo available
          if (!photoEmbedded) {
            drawRect(coverPage, phX, phY, phW, phH, colors.lightGray);
            drawRectOutline(coverPage, phX, phY, phW, phH, colors.mediumGray, 0.5);
          }
          break;
        }
        case 'address': {
          const rawAddr = el.customText || getPropertyAddress(report.property);
          const addrSize = Math.round(11 * baseFontSize);
          const addrColor = resolveElColor(el, colors.text);
          const addrLines = rawAddr.includes('\n') 
            ? rawAddr.split('\n').filter(Boolean)
            : rawAddr.split(',').map((s: string) => s.trim()).filter(Boolean);
          let addrY = elTopY - addrSize;
          for (const line of addrLines) {
            drawAlignedText(coverPage, line.trim(), elCenterX, elWidth, addrY, {
              font: el.fontWeight === 'bold' ? boldFont : bodyFont, size: addrSize, color: addrColor, textAlign: align
            });
            addrY -= addrSize + 4;
          }
          break;
        }
        case 'preparedBy': {
          const prepText = el.customText || `${t.clerkInspector.replace(':', '')} ${clerkName}`;
          const prepSize = Math.round(10 * baseFontSize);
          const prepColor = resolveElColor(el, colors.darkGray);
          drawAlignedText(coverPage, prepText, elCenterX, elWidth, elTopY - prepSize, {
            font: elFont, size: prepSize, color: prepColor, textAlign: align
          });
          break;
        }
        case 'date': {
          const rawDate = formatDate(report.scheduled_at || report.created_at, dateLocale);
          const dateStr = el.customText || `Prepared on: ${rawDate}`;
          const dateSize = Math.round(10 * baseFontSize);
          const dateColor = resolveElColor(el, colors.darkGray);
          drawAlignedText(coverPage, dateStr, elCenterX, elWidth, elTopY - dateSize, {
            font: elFont, size: dateSize, color: dateColor, textAlign: align
          });
          break;
        }
        case 'customText': {
          const txt = el.customText || el.label || '';
          if (txt) {
            const txtSize = Math.round(10 * baseFontSize);
            const txtColor = resolveElColor(el, colors.text);
            drawAlignedText(coverPage, txt, elCenterX, elWidth, elTopY - txtSize, {
              font: elFont, size: txtSize, color: txtColor, textAlign: align
            });
          }
          break;
        }
      }
    }

    // Bottom bar (always)
    if (!isFramedTheme) {
      drawRect(coverPage, 0, 0, pageWidth, 40, colors.primary);
      drawText(coverPage, t.generatedBy, margins.left, 15, { size: 9, color: colors.white });
      drawText(coverPage, `${t.reportDate} ${formatDate(new Date().toISOString(), dateLocale)}`, pageWidth - margins.right - 170, 15, { size: 9, color: colors.white });
    } else {
      // For framed themes, put generated text at bottom inside frame
      drawText(coverPage, t.generatedBy, 40, 40, { size: 8, color: colors.darkGray });
      drawText(coverPage, `${t.reportDate} ${formatDate(new Date().toISOString(), dateLocale)}`, pageWidth - 210, 40, { size: 8, color: colors.darkGray });
    }
  }

  // ============== DISCLAIMER PAGE ==============
  if (prefs.content.includeDeclarations) {
    const disclaimerPage = addPage();
    addPageHeader(disclaimerPage);
    tocEntries.push({ title: t.disclaimerTitle, page: pageCount, level: 0 });
    
    let yPos = contentTopY;
    
    drawText(disclaimerPage, t.disclaimerTitle, margins.left, yPos, { font: boldFont, size: 18, color: colors.primary });
    yPos -= 40;
    
    drawText(disclaimerPage, t.importantNotice, margins.left, yPos, { font: boldFont, size: 12, color: colors.accent });
    yPos -= 20;
    
    const disclaimerText = t.disclaimerText || prefs.disclaimer?.text || DEFAULT_PREFERENCES.disclaimer!.text;
    drawText(disclaimerPage, disclaimerText, margins.left, yPos, { size: 10, color: colors.text, maxWidth: contentWidth });
    yPos -= 60;
    
    drawText(disclaimerPage, t.purposeOfReport, margins.left, yPos, { font: boldFont, size: 12, color: colors.accent });
    yPos -= 20;
    drawText(disclaimerPage, t.purposeText1, margins.left, yPos, { size: 10, color: colors.text, maxWidth: contentWidth });
    drawText(disclaimerPage, t.purposeText2, margins.left, yPos - 15, { size: 10, color: colors.text, maxWidth: contentWidth });
    yPos -= 60;
    
    drawText(disclaimerPage, t.limitations, margins.left, yPos, { font: boldFont, size: 12, color: colors.accent });
    yPos -= 20;
    
    const limitations = [t.limitation1, t.limitation2, t.limitation3, t.limitation4, t.limitation5];
    limitations.forEach(limitation => {
      drawText(disclaimerPage, limitation, margins.left + 10, yPos, { size: 9, color: colors.text, maxWidth: contentWidth - 20 });
      yPos -= 18;
    });
    
    yPos -= 20;
    
    addPageFooter(disclaimerPage, pageCount);
  }

  // ============== TABLE OF CONTENTS ==============
  if (prefs.layout.includeTableOfContents) {
    tocPageIndex = pageCount;
    const tocPage = addPage();
    addPageHeader(tocPage);
    addPageFooter(tocPage, pageCount);
  }

  // ============== PROPERTY OVERVIEW ==============
  const overviewPage = addPage();
  addPageHeader(overviewPage);
  tocEntries.push({ title: t.propertyOverview, page: pageCount, level: 0 });
  
  let yPos = contentTopY;
  
  drawText(overviewPage, t.propertyOverview, margins.left, yPos, { font: boldFont, size: 18, color: colors.primary });
  yPos -= 40;
  
  const property = report.property;
  const propertyDetails = [
    [t.address, getPropertyAddress(property)],
    [t.propertyType.replace(':', ''), property?.property_type || t.residential],
    [t.bedrooms, property?.bedrooms?.toString() || 'N/A'],
    [t.bathrooms, property?.bathrooms?.toString() || 'N/A'],
    [t.furnishing, property?.furnishing_status || 'N/A'],
    ['UPRN', property?.uprn || 'N/A']
  ];
  
  const tableWidth = contentWidth;
  const colWidth = tableWidth / 2;
  const rowHeight = 25;
  
  propertyDetails.forEach((row, index) => {
    const rowY = yPos - (index * rowHeight);
    if (index % 2 === 0) {
      drawRect(overviewPage, margins.left, rowY - 18, tableWidth, rowHeight, colors.lightGray);
    }
    drawText(overviewPage, row[0], margins.left + 10, rowY - 5, { font: boldFont, size: 10, color: colors.darkGray });
    drawText(overviewPage, row[1], margins.left + colWidth, rowY - 5, { size: 10, color: colors.text });
  });
  
  yPos -= (propertyDetails.length * rowHeight) + 40;
  
  drawText(overviewPage, t.inspectionDetails, margins.left, yPos, { font: boldFont, size: 14, color: colors.accent });
  yPos -= 30;
  
  const inspectionDetails = [
    [t.reportNumber.replace(':', ''), `#${report.report_number || 'N/A'}`],
    [t.reportType.replace(':', ''), getReportType(report.type, t)],
    [t.inspectionDate.replace(':', ''), formatDate(report.scheduled_at || report.created_at, dateLocale)],
    [t.clerkInspector.replace(':', ''), clerkName],
    [t.tenancyStart.replace(':', ''), formatDate(report.tenancy_start_date, dateLocale)],
    [t.status, report.workflow_state || report.status || 'Draft']
  ];
  
  inspectionDetails.forEach((row, index) => {
    const rowY = yPos - (index * rowHeight);
    if (index % 2 === 0) {
      drawRect(overviewPage, margins.left, rowY - 18, tableWidth, rowHeight, colors.lightGray);
    }
    drawText(overviewPage, row[0], margins.left + 10, rowY - 5, { font: boldFont, size: 10, color: colors.darkGray });
    drawText(overviewPage, row[1], margins.left + colWidth, rowY - 5, { size: 10, color: colors.text });
  });
  
  addPageFooter(overviewPage, pageCount);

  // ============== CHECKLIST ==============
  if (prefs.content.includeChecklist) {
    const checklistPage = addPage();
    addPageHeader(checklistPage);
    tocEntries.push({ title: t.generalChecklist, page: pageCount, level: 0 });
    
    let yPos = contentTopY;
    
    drawText(checklistPage, t.generalChecklist, margins.left, yPos, { font: boldFont, size: 18, color: colors.primary });
    yPos -= 40;
    
    const checklist = report.checklists?.[0] || {};
    const custom = Array.isArray(checklist.custom_items) ? checklist.custom_items : [];

    // Rows: [label, value, notes]
    let checklistItems: any[];
    if (custom.length > 0) {
      checklistItems = custom.map((it: any) => {
        let value: any = null;
        if (it.type === 'yes_no') {
          value = it.value === 'yes' ? true : it.value === 'no' ? false : null;
        } else if (it.value !== null && it.value !== undefined && `${it.value}`.trim() !== '') {
          value = `${it.value}`;
        }
        return [String(it.label || ''), value, it.notes || ''];
      });
    } else {
      checklistItems = [
        [t.fireAlarmWorking, checklist.fire_alarm_working, checklist.fire_alarm_notes || ''],
        [t.carbonMonoxideAlarm, checklist.carbon_monoxide_alarm, ''],
        [t.smokeDetectorsCount, checklist.smoke_detectors_count?.toString(), ''],
        [t.electricityWorking, checklist.electricity_working, ''],
        [t.waterWorking, checklist.water_working, ''],
        [t.heatingWorking, checklist.heating_working, ''],
        [t.cleaningRequired, checklist.cleaning_required, checklist.cleaning_notes || ''],
        [t.petsPresent, checklist.pets_present, checklist.pet_notes || ''],
        [t.petsAllowed, checklist.pets_allowed, ''],
        [t.smokingAllowed, checklist.smoking_allowed, ''],
        [t.odorPresent, checklist.odor_present, checklist.odor_description || '']
      ];
    }

    const checkRowHeight = 28;
    let currentChecklistPage = checklistPage;
    let rowY = yPos;
    let stripe = 0;

    checklistItems.forEach((item: any) => {
      const notes = (item[2] || '').toString().trim();
      const rowHeight = checkRowHeight + (notes ? 16 : 0);

      if (rowY - rowHeight < margins.bottom + 40) {
        addPageFooter(currentChecklistPage, pageCount);
        currentChecklistPage = addPage();
        addPageHeader(currentChecklistPage);
        rowY = contentTopY;
      }

      if (stripe % 2 === 0) {
        drawRect(currentChecklistPage, margins.left, rowY - rowHeight + 8, contentWidth, rowHeight, colors.lightGray);
      }
      stripe++;

      drawText(currentChecklistPage, item[0], margins.left + 10, rowY - 8, { size: 10, color: colors.text, maxWidth: contentWidth - 100 });

      let statusText = 'N/A';
      let statusColor = colors.mediumGray;
      if (item[1] === true) { statusText = t.yes; statusColor = getConditionColor('good'); }
      else if (item[1] === false) { statusText = t.no; statusColor = getConditionColor('poor'); }
      else if (typeof item[1] === 'string' && item[1]) { statusText = item[1]; statusColor = colors.accent; }

      drawRect(currentChecklistPage, pageWidth - margins.right - 70, rowY - 18, 60, 22, statusColor);
      drawText(currentChecklistPage, statusText, pageWidth - margins.right - 60, rowY - 8, { font: boldFont, size: 9, color: colors.white });

      if (notes) {
        drawText(currentChecklistPage, notes, margins.left + 18, rowY - 26, { size: 8, color: colors.mediumGray, maxWidth: contentWidth - 110 });
      }

      rowY -= rowHeight;
    });

    yPos = rowY - 20;

    if (custom.length === 0 && (checklist.cleaning_notes || checklist.fire_alarm_notes || checklist.pet_notes || checklist.odor_description)) {
      drawText(currentChecklistPage, t.additionalNotes, margins.left, yPos, { font: boldFont, size: 12, color: colors.accent });
      yPos -= 20;
      if (checklist.cleaning_notes) { drawText(currentChecklistPage, `${t.cleaning} ${checklist.cleaning_notes}`, margins.left + 10, yPos, { size: 9, color: colors.text, maxWidth: contentWidth - 20 }); yPos -= 18; }
      if (checklist.fire_alarm_notes) { drawText(currentChecklistPage, `${t.fireAlarm} ${checklist.fire_alarm_notes}`, margins.left + 10, yPos, { size: 9, color: colors.text, maxWidth: contentWidth - 20 }); yPos -= 18; }
      if (checklist.pet_notes) { drawText(currentChecklistPage, `${t.pets} ${checklist.pet_notes}`, margins.left + 10, yPos, { size: 9, color: colors.text, maxWidth: contentWidth - 20 }); yPos -= 18; }
      if (checklist.odor_description) { drawText(currentChecklistPage, `${t.odor} ${checklist.odor_description}`, margins.left + 10, yPos, { size: 9, color: colors.text, maxWidth: contentWidth - 20 }); }
    }

    
    addPageFooter(currentChecklistPage, pageCount);
  }

  // ============== ROOM SECTIONS ==============
  const sections = (report.sections || []).slice().sort((a: any, b: any) => {
    const oa = a.section_order ?? 0;
    const ob = b.section_order ?? 0;
    if (oa !== ob) return oa - ob;
    return String(a.created_at || '').localeCompare(String(b.created_at || ''));
  });
  for (const s of sections) {
    s.items = (s.items || []).slice().sort((a: any, b: any) => {
      const oa = a.item_order ?? 0;
      const ob = b.item_order ?? 0;
      if (oa !== ob) return oa - ob;
      const na = parseInt(String(a.findings_json?.item_number ?? '').replace(/\D/g, ''), 10);
      const nb = parseInt(String(b.findings_json?.item_number ?? '').replace(/\D/g, ''), 10);
      const va = isNaN(na) ? Number.MAX_SAFE_INTEGER : na;
      const vb = isNaN(nb) ? Number.MAX_SAFE_INTEGER : nb;
      return va - vb;
    });
  }
  const media = report.media || [];

  // Download all report photos in parallel up front; the render loop then reads from cache.
  await prefetchImages(
    media
      .filter((m: any) => m.url && m.type === 'image')
      .map((m: any) => m.url as string)
  );

  
  const sanitizeText = (text: string | null | undefined): string => {
    if (!text) return '';
    return text.replace(/[\n\r]/g, ' ').replace(/\t/g, ' ').replace(/\s+/g, ' ').replace(/[^\x20-\x7E\xA0-\xFF]/g, '').trim();
  };
  
  const wrapText = (text: string, font: any, fontSize: number, maxWidth: number): string[] => {
    const cleanText = sanitizeText(text);
    if (!cleanText) return [];
    const words = cleanText.split(' ');
    const lines: string[] = [];
    let currentLine = '';
    for (const word of words) {
      if (!word) continue;
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const testWidth = font.widthOfTextAtSize(testLine, fontSize);
      if (testWidth > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);
    return lines;
  };

  const drawWrappedText = (
    page: any, text: string, x: number, y: number, maxWidth: number,
    options: { font?: any; size?: number; color?: { r: number; g: number; b: number }; lineHeight?: number } = {}
  ): number => {
    const font = options.font || bodyFont;
    const size = options.size || 9;
    const color = options.color || colors.text;
    const lineHeight = options.lineHeight || size + 4;
    const lines = wrapText(text, font, size, maxWidth);
    let currentY = y;
    for (const line of lines) {
      page.drawText(line, { x, y: currentY, size, font, color: rgb(color.r, color.g, color.b) });
      currentY -= lineHeight;
    }
    return currentY;
  };

  const calculateTextHeight = (text: string, font: any, fontSize: number, maxWidth: number, lineHeight: number): number => {
    const lines = wrapText(text, font, fontSize, maxWidth);
    return lines.length * lineHeight;
  };

  // ---- Amendment diff helpers ----
  type DiffSeg = { t: 'same' | 'del' | 'add'; s: string };
  const diffWords = (a: string, b: string): { oldSeg: DiffSeg[]; newSeg: DiffSeg[] } => {
    const tok = (s: string) => s.split(/(\s+)/).filter((p) => p.length > 0);
    const aw = tok(a || '');
    const bw = tok(b || '');
    const n = aw.length;
    const m = bw.length;
    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = aw[i] === bw[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const oldSeg: DiffSeg[] = [];
    const newSeg: DiffSeg[] = [];
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (aw[i] === bw[j]) { oldSeg.push({ t: 'same', s: aw[i] }); newSeg.push({ t: 'same', s: bw[j] }); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) { oldSeg.push({ t: 'del', s: aw[i] }); i++; }
      else { newSeg.push({ t: 'add', s: bw[j] }); j++; }
    }
    while (i < n) oldSeg.push({ t: 'del', s: aw[i++] });
    while (j < m) newSeg.push({ t: 'add', s: bw[j++] });
    return { oldSeg, newSeg };
  };

  const drawRichWrapped = (
    page: any,
    segs: DiffSeg[],
    x: number,
    y: number,
    maxWidth: number,
    opts: {
      size: number;
      lineHeight: number;
      regularFont: any;
      accentFont: any;
      regularColor: { r: number; g: number; b: number };
      accentColor: { r: number; g: number; b: number };
      strike?: boolean;
      accentKind: 'del' | 'add';
    }
  ): number => {
    const { size, lineHeight, regularFont, accentFont, regularColor, accentColor, strike, accentKind } = opts;
    type Atom = { text: string; isSpace: boolean; accent: boolean };
    const atoms: Atom[] = [];
    for (const seg of segs) {
      if (!seg.s) continue;
      // Preserve whitespace tokens so words don't run together
      const parts = seg.s.split(/(\s+)/).filter((p) => p.length > 0);
      for (const p of parts) {
        const isSpace = /^\s+$/.test(p);
        const text = isSpace ? ' ' : sanitizeText(p);
        if (!text) continue;
        atoms.push({ text, isSpace, accent: !isSpace && seg.t === accentKind });
      }
    }
    const widthOf = (a: Atom) => (a.accent ? accentFont : regularFont).widthOfTextAtSize(a.text, size);
    const lines: Atom[][] = [];
    let cur: Atom[] = [];
    let curW = 0;
    for (const a of atoms) {
      const w = widthOf(a);
      if (a.isSpace) {
        if (cur.length === 0) continue;
        cur.push(a); curW += w;
      } else {
        if (curW + w > maxWidth && cur.length > 0) {
          while (cur.length && cur[cur.length - 1].isSpace) { curW -= widthOf(cur.pop()!); }
          lines.push(cur); cur = []; curW = 0;
        }
        cur.push(a); curW += w;
      }
    }
    if (cur.length) {
      while (cur.length && cur[cur.length - 1].isSpace) cur.pop();
      if (cur.length) lines.push(cur);
    }
    let cy = y;
    for (const line of lines) {
      let cx = x;
      let lineWidth = 0;
      for (const a of line) {
        const f = a.accent ? accentFont : regularFont;
        const c = a.accent ? accentColor : regularColor;
        page.drawText(a.text, { x: cx, y: cy, size, font: f, color: rgb(c.r, c.g, c.b) });
        const w = f.widthOfTextAtSize(a.text, size);
        cx += w; lineWidth += w;
      }
      if (strike && lineWidth > 0) {
        const sy = cy + size * 0.32;
        page.drawLine({
          start: { x, y: sy },
          end: { x: x + lineWidth, y: sy },
          thickness: 0.4,
          color: rgb(regularColor.r, regularColor.g, regularColor.b),
        });
      }
      cy -= lineHeight;
    }
    return cy;
  };

  const amendColor = { r: 0.72, g: 0.45, b: 0.05 };
  const drawAmendmentDiff = (
    page: any,
    original: string,
    current: string,
    x: number,
    y: number,
    maxWidth: number,
    size = 10,
    lineHeight = 14
  ): number => {
    const { oldSeg, newSeg } = diffWords(original || '', current || '');
    // Mini label "Original:"
    drawText(page, 'Original:', x, y, { font: boldFont, size: 7, color: colors.darkGray });
    let cy = y - 11;
    cy = drawRichWrapped(page, oldSeg, x, cy, maxWidth, {
      size, lineHeight,
      regularFont: bodyFont,
      accentFont: boldFont,
      regularColor: colors.darkGray,
      accentColor: amendColor,
      strike: true,
      accentKind: 'del',
    });
    cy -= 4;
    drawText(page, 'Amended:', x, cy, { font: boldFont, size: 7, color: amendColor });
    cy -= 11;
    cy = drawRichWrapped(page, newSeg, x, cy, maxWidth, {
      size, lineHeight,
      regularFont: bodyFont,
      accentFont: boldFont,
      regularColor: colors.text,
      accentColor: amendColor,
      strike: false,
      accentKind: 'add',
    });
    return cy;
  };


  // Get image slot sizing from preferences
  const { slotW: imgSlotW, slotH: imgSlotH, imagesPerRow } = getImageSlotSize(
    prefs.content.imageSize, prefs.content.imagesPerPage, contentWidth
  );

  // Photo/room matching helpers.
  // Room titles can be renamed (or generated by AI) after photos were captured,
  // so an exact room_name === section.title comparison silently drops photos.
  const normalizeRoom = (v: string | null | undefined) =>
    (v || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const isAudioMedia = (m: any) =>
    m.type === 'audio' || ['.webm', '.mp3', '.wav', '.ogg'].some((e) => (m.url || '').toLowerCase().includes(e));
  const usedMediaIds = new Set<string>();
  const sectionTitleNorms = new Set(sections.map((s: any) => normalizeRoom(s.title)));



  for (const section of sections) {
    let currentPage = addPage();
    addPageHeader(currentPage);
    tocEntries.push({ title: `${t.schedule}: ${section.title}`, page: pageCount, level: 1 });
    
    let yPos = contentTopY - 10; // Extra gap below page header to prevent overlap
    
    // Room title bar — respect roomTitle element color from content page layout if set
    const contentPageElements = prefs.layout.pageLayouts?.content?.elements || [];
    const roomTitleEl = contentPageElements.find((e: any) => e.type === 'roomTitle');
    const roomTitleBg = roomTitleEl?.color ? hslToRgb(roomTitleEl.color) : colors.primary;
    drawRect(currentPage, margins.left, yPos - 5, contentWidth, 30, roomTitleBg);
    drawText(currentPage, section.title?.toUpperCase() || 'ROOM', margins.left + 15, yPos + 5, { font: boldFont, size: 14, color: colors.white });
    yPos -= 50;
    
    const items = section.items || [];
    
    if (items.length > 0) {
      for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
        const item = items[itemIndex];
        const findings = item.findings_json || {};
        const baseline = item.amendment_baseline_json || null;
        const isAmended = (field: 'notes' | 'condition' | 'condition_text' | 'change_statement') => {
          if (!baseline) return false;
          const current = field === 'condition_text'
            ? (findings.condition_text ?? null)
            : (item[field] ?? null);
          const original = baseline[field] ?? null;
          return String(current ?? '') !== String(original ?? '');
        };

        const itemName = item.name || 'Item';
        const conditionEnum = item.condition || 'N/A';
        const conditionText = findings.condition_text || '';
        const description = findings.description || item.notes || '';

        const descAmended = isAmended('notes');
        const condAmended = isAmended('condition_text') || isAmended('condition');
        const changeAmended = isAmended('change_statement');

        const descOriginal = descAmended ? String(baseline?.notes ?? '') : '';
        const condOriginal = condAmended ? String(baseline?.condition_text ?? baseline?.condition ?? '') : '';
        const changeOriginal = changeAmended ? String(baseline?.change_statement ?? '') : '';

        const descHeight = description
          ? calculateTextHeight(description, bodyFont, 10, contentWidth - 30, 14)
            + (descAmended ? (calculateTextHeight(descOriginal, bodyFont, 10, contentWidth - 30, 14) + 26) : 0)
          : 0;
        const condHeight = conditionText
          ? calculateTextHeight(conditionText, bodyFont, 10, contentWidth - 30, 14)
            + (condAmended ? (calculateTextHeight(condOriginal, bodyFont, 10, contentWidth - 30, 14) + 26) : 0)
          : 0;
        const hasChange = report.type === 'check_out' && !!item.change_status;
        const changeStmt = (hasChange && item.change_status === 'changed' && item.change_statement) ? String(item.change_statement) : '';
        const changeBody = changeStmt
          ? calculateTextHeight(changeStmt, bodyFont, 10, contentWidth - 30, 14)
            + (changeAmended ? (calculateTextHeight(changeOriginal, bodyFont, 10, contentWidth - 30, 14) + 26) : 0)
          : 0;
        const changeHeight = hasChange ? (13 + (changeStmt ? changeBody + 8 : 0)) : 0;
        const minItemHeight = 60 + Math.max(descHeight, 15) + (conditionText ? condHeight + 25 : 0) + changeHeight;

        if (yPos < margins.bottom + minItemHeight + 50) {
          addPageFooter(currentPage, pageCount);
          currentPage = addPage();
          addPageHeader(currentPage);
          yPos = contentContinueY;
          drawText(currentPage, `${section.title} ${t.continued}`, margins.left, yPos, { font: boldFont, size: 12, color: colors.primary });
          yPos -= 30;
        }

        if (itemIndex % 2 === 0) {
          drawRect(currentPage, margins.left, yPos - 5, contentWidth, 25, { r: 0.96, g: 0.96, b: 0.98 });
        }

        // Item reference number
        if (prefs.content.showItemReferences) {
          drawText(currentPage, `${itemIndex + 1}. ${itemName}`, margins.left + 10, yPos, { font: boldFont, size: 10, color: colors.primary });
        } else {
          drawText(currentPage, itemName, margins.left + 10, yPos, { font: boldFont, size: 10, color: colors.primary });
        }


        yPos -= 25;

        if (description) {
          const amend = descAmended;
          const label = amend ? `${t.description} (Amended)` : t.description;
          drawText(currentPage, label, margins.left + 15, yPos, { font: boldFont, size: 8, color: amend ? amendColor : colors.darkGray });
          yPos -= 13;
          if (amend) {
            yPos = drawAmendmentDiff(currentPage, descOriginal, description, margins.left + 15, yPos, contentWidth - 30);
          } else {
            yPos = drawWrappedText(currentPage, description, margins.left + 15, yPos, contentWidth - 30, { size: 10, color: colors.text, lineHeight: 14, font: bodyFont });
          }
          yPos -= 8;
        }

        if (conditionText) {
          const amend = condAmended;
          const label = amend ? `${t.condition} (Amended)` : t.condition;
          drawText(currentPage, label, margins.left + 15, yPos, { font: boldFont, size: 8, color: amend ? amendColor : colors.darkGray });
          yPos -= 13;
          if (amend) {
            yPos = drawAmendmentDiff(currentPage, condOriginal, conditionText, margins.left + 15, yPos, contentWidth - 30);
          } else {
            yPos = drawWrappedText(currentPage, conditionText, margins.left + 15, yPos, contentWidth - 30, { size: 10, color: colors.text, lineHeight: 14, font: bodyFont });
          }
          yPos -= 8;
        }

        if (report.type === 'check_out' && item.change_status) {
          const amend = changeAmended;
          const label = item.change_status === 'changed'
            ? (amend ? 'Changed from Check-In (Amended):' : 'Changed from Check-In:')
            : 'Unchanged from Check-In';
          drawText(currentPage, label, margins.left + 15, yPos, { font: boldFont, size: 8, color: amend ? amendColor : colors.darkGray });
          yPos -= 13;
          if (item.change_status === 'changed' && item.change_statement) {
            if (amend) {
              yPos = drawAmendmentDiff(currentPage, changeOriginal, String(item.change_statement), margins.left + 15, yPos, contentWidth - 30);
            } else {
              yPos = drawWrappedText(currentPage, item.change_statement, margins.left + 15, yPos, contentWidth - 30, { size: 10, color: colors.text, lineHeight: 14, font: bodyFont });
            }
            yPos -= 8;
          }
        }
        
        drawLine(currentPage, margins.left, yPos, pageWidth - margins.right, yPos, colors.mediumGray, 0.5);
        yPos -= 15;
      }
    } else {
      drawText(currentPage, t.noItemsRecorded, margins.left + 20, yPos, { size: 10, color: colors.darkGray });
      yPos -= 30;
    }
    
    // Room images
    const sectionNorm = normalizeRoom(section.title);
    const roomMedia = media.filter((m: any) => {
      if (isAudioMedia(m)) return false;
      const byItem = (section.items || []).some((item: any) => item.id === m.item_id);
      if (byItem) return true;
      if (!sectionNorm) return false;
      // Mirror the editable report's matching: room_name, else caption prefix
      if (m.room_name) return normalizeRoom(m.room_name) === sectionNorm;
      const captionRoom = (m.caption || '').split(' - ')[0];
      return normalizeRoom(captionRoom) === sectionNorm;
    });
    roomMedia.forEach((m: any) => usedMediaIds.add(m.id));

    
    if (roomMedia.length > 0) {
      const needNewPageForImages = yPos < margins.bottom + imgSlotH + 60;
      if (needNewPageForImages) {
        addPageFooter(currentPage, pageCount);
        currentPage = addPage();
        addPageHeader(currentPage);
        yPos = contentContinueY;
      }
      
      drawText(currentPage, `${section.title} - ${t.photographs}`, margins.left, yPos, { font: boldFont, size: 12, color: colors.accent });
      yPos -= 30;
      
      let imageIndex = 0;
      const gap = 10;
      
      for (const mediaItem of roomMedia) {
        const col = imageIndex % imagesPerRow;
        const imgX = margins.left + (col * (imgSlotW + gap));
        
        if (col === 0 && imageIndex > 0) {
          yPos -= imgSlotH + 40;
          
          if (yPos < margins.bottom + imgSlotH + 50) {
            addPageFooter(currentPage, pageCount);
            currentPage = addPage();
            addPageHeader(currentPage);
            yPos = contentContinueY;
            drawText(currentPage, `${section.title} - ${t.photographsContinued}`, margins.left, yPos, { font: boldFont, size: 12, color: colors.accent });
            yPos -= 30;
          }
        }
        
        const imgY = yPos - imgSlotH;
        
        // Draw uniform image frame background
        drawRect(currentPage, imgX, imgY, imgSlotW, imgSlotH, colors.lightGray);

        try {
          const imageBytes = await fetchImageAsBytes(mediaItem.url);
          if (imageBytes) {
            let embeddedImage;
            const fmt = detectImageFormat(imageBytes);
            if (fmt === 'png') { embeddedImage = await pdfDoc.embedPng(imageBytes); }
            else if (fmt === 'jpeg') { embeddedImage = await pdfDoc.embedJpg(imageBytes); }
            else { try { embeddedImage = await pdfDoc.embedJpg(imageBytes); } catch { embeddedImage = await pdfDoc.embedPng(imageBytes); } }
            
            drawImageWithSavedRotation(
              currentPage,
              embeddedImage,
              imgX,
              imgY,
              imgSlotW,
              imgSlotH,
              mediaItem.annotations_json?.rotation || 0,
            );
          } else {
            drawText(currentPage, t.imageUnavailable, imgX + (imgSlotW / 2) - 40, imgY + (imgSlotH / 2) - 5, { size: 9, color: colors.darkGray });
          }
        } catch (e) {
          console.log('Could not embed image:', e);
          drawText(currentPage, t.imageUnavailable, imgX + (imgSlotW / 2) - 40, imgY + (imgSlotH / 2) - 5, { size: 9, color: colors.darkGray });
        }
        
        if (prefs.content.showImageCaptions && mediaItem.caption) {
          const captionLines = wrapText(mediaItem.caption, bodyFont, 8, imgSlotW - 10);
          let captionY = imgY - 12;
          for (const line of captionLines.slice(0, 2)) {
            drawText(currentPage, line, imgX, captionY, { size: 8, color: colors.darkGray });
            captionY -= 10;
          }
        }
        
        imageIndex++;
      }
      
      const rowsUsed = Math.ceil(imageIndex / imagesPerRow);
      if (rowsUsed > 0 && imageIndex % imagesPerRow !== 0) {
        yPos -= imgSlotH + 40;
      }
    }
    
    addPageFooter(currentPage, pageCount);
  }

  // ============== UNMATCHED ROOM PHOTOS ==============
  // Intentionally not rendered: the PDF must mirror the editable report exactly,
  // so photos that do not belong to any current section are omitted.



  // ============== KEYS SECTION ==============
  if (prefs.content.includeKeys && report.keys?.length > 0) {
    const keysPage = addPage();
    addPageHeader(keysPage);
    tocEntries.push({ title: t.keys, page: pageCount, level: 0 });
    
    let yPos = contentTopY;
    
    drawText(keysPage, t.keys, margins.left, yPos, { font: boldFont, size: 18, color: colors.primary });
    yPos -= 40;
    
    drawRect(keysPage, margins.left, yPos - 5, contentWidth, 25, colors.lightGray);
    drawText(keysPage, t.descriptionCol, margins.left + 10, yPos + 2, { font: boldFont, size: 10, color: colors.darkGray });
    drawText(keysPage, t.quantity, margins.left + contentWidth - 100, yPos + 2, { font: boldFont, size: 10, color: colors.darkGray });
    yPos -= 30;
    
    report.keys.forEach((key: any, index: number) => {
      if (index % 2 === 0) {
        drawRect(keysPage, margins.left, yPos - 15, contentWidth, 25, { r: 0.98, g: 0.98, b: 0.98 });
      }
      drawText(keysPage, key.description, margins.left + 10, yPos - 5, { size: 10, color: colors.text });
      drawText(keysPage, (key.quantity || 1).toString(), margins.left + contentWidth - 90, yPos - 5, { font: boldFont, size: 10, color: colors.text });
      yPos -= 25;
    });
    
    addPageFooter(keysPage, pageCount);
  }

  // ============== METERS SECTION ==============
  if (prefs.content.includeMeters && report.meters?.length > 0) {
    const metersPage = addPage();
    addPageHeader(metersPage);
    tocEntries.push({ title: t.meterReadings, page: pageCount, level: 0 });
    
    let yPos = contentTopY;
    
    drawText(metersPage, t.meterReadings, margins.left, yPos, { font: boldFont, size: 18, color: colors.primary });
    yPos -= 40;
    
    drawRect(metersPage, margins.left, yPos - 5, contentWidth, 25, colors.lightGray);
    drawText(metersPage, t.type, margins.left + 10, yPos + 2, { font: boldFont, size: 10, color: colors.darkGray });
    drawText(metersPage, t.reading, margins.left + 200, yPos + 2, { font: boldFont, size: 10, color: colors.darkGray });
    drawText(metersPage, t.unit, margins.left + 350, yPos + 2, { font: boldFont, size: 10, color: colors.darkGray });
    yPos -= 30;
    
    report.meters.forEach((meter: any, index: number) => {
      if (index % 2 === 0) {
        drawRect(metersPage, margins.left, yPos - 15, contentWidth, 25, { r: 0.98, g: 0.98, b: 0.98 });
      }
      drawText(metersPage, meter.type, margins.left + 10, yPos - 5, { size: 10, color: colors.text });
      drawText(metersPage, meter.reading?.toString() || '0', margins.left + 200, yPos - 5, { font: boldFont, size: 10, color: colors.text });
      drawText(metersPage, meter.unit || '', margins.left + 350, yPos - 5, { size: 10, color: colors.darkGray });
      yPos -= 25;
    });
    
    addPageFooter(metersPage, pageCount);
  }

  // ============== DECLARATION & SIGNATURES ==============
  if (prefs.layout.includeSignaturePage) {
    const sigPage = addPage();
    addPageHeader(sigPage);
    tocEntries.push({ title: t.declarationSignatures, page: pageCount, level: 0 });
    
    let yPos = contentTopY;
    
    drawText(sigPage, t.declarationSignatures, margins.left, yPos, { font: boldFont, size: 18, color: colors.primary });
    yPos -= 40;
    
    const signatures = report.signatures || [];
    const landlordSignature = signatures.find((s: any) => s.role === 'landlord' || s.role === 'agent');
    const tenantSignature = signatures.find((s: any) => s.role === 'tenant');
    const clerkSignature = signatures.find((s: any) => s.role === 'clerk');
    
    drawText(sigPage, t.landlordDeclarationTitle, margins.left, yPos, { font: boldFont, size: 12, color: colors.accent });
    yPos -= 25;
    drawText(sigPage, t.landlordDeclarationText, margins.left, yPos, { size: 10, color: colors.text, maxWidth: contentWidth });
    yPos -= 60;
    
    const sigBoxWidth = contentWidth / 2 - 20;
    const sigBoxHeight = 90;
    const drawSignatureBlock = (sig: any, fallbackLabel: string, fallbackName?: string) => {
      drawRect(sigPage, margins.left, yPos - sigBoxHeight + 10, sigBoxWidth, sigBoxHeight, colors.lightGray);
      const imgX = margins.left + sigBoxWidth - 170;
      const imgY = yPos - 55;
      // text column on the left
      const textX = margins.left + 10;
      if (sig?.signature_image_url) {
        drawText(sigPage, `${t.name} ${sig.name}`, textX, yPos - 10, { size: 9, color: colors.text });
        drawText(sigPage, `${t.date} ${formatDate(sig.signed_at, dateLocale)}`, textX, yPos - sigBoxHeight + 25, { size: 9, color: colors.text });
      } else {
        drawText(sigPage, fallbackLabel, textX, yPos - 10, { size: 9, color: colors.darkGray });
        if (fallbackName) drawText(sigPage, `${t.name} ${fallbackName}`, textX, yPos - 30, { size: 9, color: colors.text });
        drawText(sigPage, t.date, textX, yPos - sigBoxHeight + 25, { size: 9, color: colors.darkGray });
      }
      return { imgX, imgY };
    };

    let block = drawSignatureBlock(landlordSignature, t.landlordSignature);
    if (landlordSignature?.signature_image_url) {
      try {
        const sigBytes = await fetchImageAsBytes(landlordSignature.signature_image_url);
        if (sigBytes) {
          const sigImage = await pdfDoc.embedPng(sigBytes);
          const sigDims = sigImage.scaleToFit(150, 45);
          sigPage.drawImage(sigImage, { x: block.imgX, y: block.imgY, width: sigDims.width, height: sigDims.height });
        }
      } catch (e) { console.error('Error embedding landlord signature:', e); }
    }

    yPos -= sigBoxHeight + 30;
    
    drawText(sigPage, t.tenantDeclarationTitle, margins.left, yPos, { font: boldFont, size: 12, color: colors.accent });
    yPos -= 25;
    drawText(sigPage, t.tenantDeclarationText, margins.left, yPos, { size: 10, color: colors.text, maxWidth: contentWidth });
    yPos -= 60;
    
    block = drawSignatureBlock(tenantSignature, t.tenantSignature);
    if (tenantSignature?.signature_image_url) {
      try {
        const sigBytes = await fetchImageAsBytes(tenantSignature.signature_image_url);
        if (sigBytes) {
          const sigImage = await pdfDoc.embedPng(sigBytes);
          const sigDims = sigImage.scaleToFit(150, 45);
          sigPage.drawImage(sigImage, { x: block.imgX, y: block.imgY, width: sigDims.width, height: sigDims.height });
        }
      } catch (e) { console.error('Error embedding tenant signature:', e); }
    }
    
    yPos -= sigBoxHeight + 30;
    
    drawText(sigPage, t.clerkCertification, margins.left, yPos, { font: boldFont, size: 12, color: colors.accent });
    yPos -= 25;
    const clerkCertification = t.clerkCertificationText.replace('{clerkName}', clerkName);
    drawText(sigPage, clerkCertification, margins.left, yPos, { size: 10, color: colors.text, maxWidth: contentWidth });
    yPos -= 50;
    
    block = drawSignatureBlock(
      clerkSignature,
      t.clerkSignature,
      clerkSignature ? undefined : clerkName,
    );
    if (clerkSignature?.signature_image_url) {
      try {
        const sigBytes = await fetchImageAsBytes(clerkSignature.signature_image_url);
        if (sigBytes) {
          const sigImage = await pdfDoc.embedPng(sigBytes);
          const sigDims = sigImage.scaleToFit(150, 45);
          sigPage.drawImage(sigImage, { x: block.imgX, y: block.imgY, width: sigDims.width, height: sigDims.height });
        }
      } catch (e) { console.error('Error embedding clerk signature:', e); }
    }
    
    addPageFooter(sigPage, pageCount);
  }

  // ============== POPULATE TABLE OF CONTENTS ==============
  if (prefs.layout.includeTableOfContents && tocPageIndex >= 0) {
    const tocPage = pdfDoc.getPage(tocPageIndex);
    
    let yPos = contentTopY;
    
    drawText(tocPage, t.tableOfContents, margins.left, yPos, { font: boldFont, size: 18, color: colors.primary });
    yPos -= 40;
    
    tocEntries.sort((a, b) => a.page - b.page);
    
    tocEntries.forEach((entry) => {
      const indent = entry.level * 15;
      const title = entry.title;
      const maxTitleLength = 50 - entry.level * 2;
      const displayTitle = title.length > maxTitleLength ? title.substring(0, maxTitleLength - 3) + '...' : title;
      const dotCount = Math.max(5, 55 - displayTitle.length - entry.level * 2);
      const dotLeader = '.'.repeat(dotCount);
      
      drawText(tocPage, displayTitle, margins.left + 20 + indent, yPos, { 
        size: entry.level === 0 ? 11 : 10, 
        font: entry.level === 0 ? boldFont : bodyFont,
        color: colors.text 
      });
      drawText(tocPage, dotLeader, margins.left + 25 + indent + displayTitle.length * 6, yPos, { size: 10, color: colors.mediumGray });
      drawText(tocPage, String(entry.page), pageWidth - margins.right - 30, yPos, { size: 11, color: colors.text });
      yPos -= 22;
      
      if (yPos < margins.bottom + 50) return;
    });
  }

  const pdfBytes = await pdfDoc.save();
  return pdfBytes;
}
