// Template Preferences Type System for Professional Inspection Reports

export type PageElementType = 
  | 'logo' | 'companyName' | 'contactDetails' | 'reportTitle' | 'address' | 'date' | 'divider'
  | 'propertyPhoto' | 'preparedBy'
  | 'tocTitle' | 'tocList' | 'pageHeader' | 'roomTitle' | 'itemsTable' | 'imageGrid'
  | 'checklistTable' | 'signatureBlock' | 'declarationText' | 'customText'
  | 'conditionGuide' | 'propertyTable' | 'inspectionTable' | 'keysTable' | 'metersTable';

export interface CoverPageElement {
  id: string;
  type: PageElementType;
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  width: number; // percentage 0-100
  height?: number; // percentage 0-100
  visible: boolean;
  fontSize?: number; // relative size multiplier
  label?: string; // for custom text elements
  textAlign?: 'left' | 'center' | 'right';
  color?: string; // HSL override e.g. "222 47% 11%"
  fontWeight?: 'normal' | 'bold';
  customText?: string; // user-edited text override
}

export type BorderStyle = 'none' | 'filigree' | 'cornerAccent' | 'tiledMosaic' | 'boldFrame' | 'swooshWave';

export type ReportPageType = 'cover' | 'disclaimer' | 'toc' | 'propertyOverview' | 'checklist' | 'content' | 'keys' | 'meters' | 'signatures';

export interface PageLayout {
  elements: CoverPageElement[];
}

export interface CoverPageLayout {
  elements: CoverPageElement[];
}

export const DEFAULT_COVER_ELEMENTS: CoverPageElement[] = [
  { id: 'logo', type: 'logo', x: 25, y: 8, width: 40, visible: true, textAlign: 'left' },
  { id: 'contactDetails', type: 'contactDetails', x: 78, y: 18, width: 40, visible: true, fontSize: 0.7, textAlign: 'right' },
  { id: 'reportTitle', type: 'reportTitle', x: 30, y: 32, width: 55, visible: true, fontSize: 1.2, textAlign: 'left' },
  { id: 'propertyPhoto', type: 'propertyPhoto', x: 25, y: 50, width: 35, height: 22, visible: true },
  { id: 'address', type: 'address', x: 72, y: 50, width: 45, visible: true, fontSize: 0.9, textAlign: 'right' },
  { id: 'preparedBy', type: 'preparedBy', x: 22, y: 75, width: 40, visible: true, fontSize: 0.8, textAlign: 'left' },
  { id: 'date', type: 'date', x: 22, y: 82, width: 40, visible: true, fontSize: 0.8, textAlign: 'left' },
];

export const DEFAULT_TOC_ELEMENTS: CoverPageElement[] = [
  { id: 'toc-header', type: 'pageHeader', x: 50, y: 5, width: 90, height: 6, visible: true, fontSize: 1.2, label: 'Table of Contents' },
  { id: 'toc-list', type: 'tocList', x: 50, y: 45, width: 80, height: 70, visible: true },
];

export const DEFAULT_CONTENT_ELEMENTS: CoverPageElement[] = [
  { id: 'content-header', type: 'pageHeader', x: 50, y: 5, width: 90, height: 6, visible: true, fontSize: 1, label: 'Company Name — Inventory Report' },
  { id: 'content-room', type: 'roomTitle', x: 50, y: 14, width: 90, height: 5, visible: true, fontSize: 1.1 },
  { id: 'content-items', type: 'itemsTable', x: 50, y: 42, width: 90, height: 40, visible: true },
  { id: 'content-images', type: 'imageGrid', x: 50, y: 78, width: 90, height: 18, visible: true },
];

export const DEFAULT_CHECKLIST_ELEMENTS: CoverPageElement[] = [
  { id: 'checklist-header', type: 'pageHeader', x: 50, y: 5, width: 90, height: 6, visible: true, fontSize: 1.2, label: 'Property Checklist' },
  { id: 'checklist-table', type: 'checklistTable', x: 50, y: 45, width: 90, height: 70, visible: true },
];

export const DEFAULT_SIGNATURE_ELEMENTS: CoverPageElement[] = [
  { id: 'sig-header', type: 'pageHeader', x: 50, y: 5, width: 90, height: 6, visible: true, fontSize: 1.2, label: 'Signatures & Declarations' },
  { id: 'sig-declaration', type: 'declarationText', x: 50, y: 25, width: 85, height: 20, visible: true, fontSize: 0.8 },
  { id: 'sig-block', type: 'signatureBlock', x: 50, y: 65, width: 85, height: 30, visible: true },
];

export const DEFAULT_DISCLAIMER_ELEMENTS: CoverPageElement[] = [
  { id: 'disc-header', type: 'pageHeader', x: 50, y: 5, width: 90, height: 6, visible: true, fontSize: 1.2, label: 'Disclaimer & Declaration' },
  { id: 'disc-text', type: 'declarationText', x: 50, y: 25, width: 85, height: 15, visible: true, fontSize: 0.8, customText: 'This inventory has been prepared as a true and accurate record of the contents and condition of the property at the time of inspection.' },
  { id: 'disc-guide', type: 'conditionGuide', x: 50, y: 65, width: 85, height: 35, visible: true },
];

export const DEFAULT_PROPERTY_OVERVIEW_ELEMENTS: CoverPageElement[] = [
  { id: 'overview-header', type: 'pageHeader', x: 50, y: 5, width: 90, height: 6, visible: true, fontSize: 1.2, label: 'Property Overview' },
  { id: 'overview-property', type: 'propertyTable', x: 50, y: 30, width: 90, height: 25, visible: true },
  { id: 'overview-inspection', type: 'inspectionTable', x: 50, y: 68, width: 90, height: 25, visible: true },
];

export const DEFAULT_KEYS_ELEMENTS: CoverPageElement[] = [
  { id: 'keys-header', type: 'pageHeader', x: 50, y: 5, width: 90, height: 6, visible: true, fontSize: 1.2, label: 'Keys' },
  { id: 'keys-table', type: 'keysTable', x: 50, y: 45, width: 90, height: 60, visible: true },
];

export const DEFAULT_METERS_ELEMENTS: CoverPageElement[] = [
  { id: 'meters-header', type: 'pageHeader', x: 50, y: 5, width: 90, height: 6, visible: true, fontSize: 1.2, label: 'Meter Readings' },
  { id: 'meters-table', type: 'metersTable', x: 50, y: 45, width: 90, height: 60, visible: true },
];

export const DEFAULT_PAGE_LAYOUTS: Record<ReportPageType, PageLayout> = {
  cover: { elements: [...DEFAULT_COVER_ELEMENTS] },
  disclaimer: { elements: [...DEFAULT_DISCLAIMER_ELEMENTS] },
  toc: { elements: [...DEFAULT_TOC_ELEMENTS] },
  propertyOverview: { elements: [...DEFAULT_PROPERTY_OVERVIEW_ELEMENTS] },
  checklist: { elements: [...DEFAULT_CHECKLIST_ELEMENTS] },
  content: { elements: [...DEFAULT_CONTENT_ELEMENTS] },
  keys: { elements: [...DEFAULT_KEYS_ELEMENTS] },
  meters: { elements: [...DEFAULT_METERS_ELEMENTS] },
  signatures: { elements: [...DEFAULT_SIGNATURE_ELEMENTS] },
};

export interface TemplatePreferences {
  version: "1.0";
  theme: TemplateTheme;
  branding: BrandingSettings;
  layout: LayoutSettings;
  content: ContentSettings;
}

export type TemplateTheme = 
  | "professional" 
  | "modern" 
  | "corporate"
  | "elegant"
  | "bold"
  | "emphasis"
  | "executive"
  | "detailed";

export interface BrandingSettings {
  logoUrl?: string;
  companyName?: string;
  companyPhone?: string;
  companyEmail?: string;
  companyWebsite?: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  fontFamily: FontFamily;
  logoHeight?: number; // px height 40-200, default 60
}

export type FontFamily = 
  | "helvetica" 
  | "times" 
  | "arial" 
  | "georgia" 
  | "roboto";

export interface LayoutSettings {
  pageSize: "A4" | "letter";
  orientation: "portrait" | "landscape";
  margins: { top: number; right: number; bottom: number; left: number };
  includeCoverPage: boolean;
  includeTableOfContents: boolean;
  includeExecutiveSummary: boolean;
  includeSignaturePage: boolean;
  showPageNumbers: boolean;
  showTenantInitials: boolean;
  coverPageLayout?: CoverPageLayout;
  pageLayouts?: Record<ReportPageType, PageLayout>;
  borderStyle?: BorderStyle;
}

export interface ContentSettings {
  imagesPerPage: 1 | 2 | 3 | 4 | 6;
  imageSize: "small" | "medium" | "large";
  showImageCaptions: boolean;
  showImageTimestamps: boolean;
  showConditionBadges: boolean;
  showItemReferences: boolean;
  groupImagesBy: "room" | "item" | "end";
  includeMeters: boolean;
  includeKeys: boolean;
  includeDeclarations: boolean;
  includeChecklist: boolean;
}

// Theme presets
export const TEMPLATE_THEMES: Record<TemplateTheme, {
  name: string;
  description: string;
  preview: string;
  defaults: Partial<TemplatePreferences>;
}> = {
  professional: {
    name: "Professional",
    description: "Clean, corporate look ideal for property management",
    preview: "professional-preview",
    defaults: {
      branding: {
        primaryColor: "222 47% 11%",
        secondaryColor: "0 0% 98%",
        accentColor: "217 91% 60%",
        fontFamily: "helvetica"
      },
      layout: {
        pageSize: "A4",
        orientation: "portrait",
        margins: { top: 25, right: 20, bottom: 25, left: 20 },
        includeCoverPage: true,
        includeTableOfContents: true,
        includeExecutiveSummary: true,
        includeSignaturePage: true,
        showPageNumbers: true,
        showTenantInitials: true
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
      }
    }
  },
  modern: {
    name: "Modern",
    description: "Contemporary design with bold colors",
    preview: "modern-preview",
    defaults: {
      branding: {
        primaryColor: "262 83% 58%",
        secondaryColor: "240 5% 96%",
        accentColor: "142 76% 36%",
        fontFamily: "roboto"
      },
      layout: {
        pageSize: "A4",
        orientation: "portrait",
        margins: { top: 20, right: 15, bottom: 20, left: 15 },
        includeCoverPage: true,
        includeTableOfContents: false,
        includeExecutiveSummary: true,
        includeSignaturePage: true,
        showPageNumbers: true,
        showTenantInitials: false
      },
      content: {
        imagesPerPage: 6,
        imageSize: "small",
        showImageCaptions: true,
        showImageTimestamps: true,
        showConditionBadges: true,
        showItemReferences: false,
        groupImagesBy: "room",
        includeMeters: true,
        includeKeys: true,
        includeDeclarations: false,
        includeChecklist: true
      }
    }
  },
  corporate: {
    name: "Corporate",
    description: "Navy blue framed style inspired by professional inventory firms",
    preview: "corporate-preview",
    defaults: {
      branding: {
        primaryColor: "216 55% 28%",
        secondaryColor: "0 0% 99%",
        accentColor: "216 72% 45%",
        fontFamily: "helvetica"
      },
      layout: {
        pageSize: "A4",
        orientation: "portrait",
        margins: { top: 20, right: 18, bottom: 20, left: 18 },
        includeCoverPage: true,
        includeTableOfContents: true,
        includeExecutiveSummary: true,
        includeSignaturePage: true,
        showPageNumbers: true,
        showTenantInitials: true
      },
      content: {
        imagesPerPage: 2,
        imageSize: "large",
        showImageCaptions: true,
        showImageTimestamps: true,
        showConditionBadges: true,
        showItemReferences: true,
        groupImagesBy: "item",
        includeMeters: true,
        includeKeys: true,
        includeDeclarations: true,
        includeChecklist: true
      }
    }
  },
  emphasis: {
    name: "Emphasis",
    description: "Navy framed cover with centered branding, inspired by Emphasis reports",
    preview: "emphasis-preview",
    defaults: {
      branding: {
        primaryColor: "213 50% 22%",
        secondaryColor: "210 25% 96%",
        accentColor: "213 60% 40%",
        fontFamily: "helvetica",
        logoHeight: 80
      },
      layout: {
        pageSize: "A4",
        orientation: "portrait",
        margins: { top: 22, right: 18, bottom: 22, left: 18 },
        includeCoverPage: true,
        includeTableOfContents: true,
        includeExecutiveSummary: true,
        includeSignaturePage: true,
        showPageNumbers: true,
        showTenantInitials: true,
        coverPageLayout: {
          elements: [
            { id: 'logo', type: 'logo', x: 50, y: 12, width: 35, visible: true },
            { id: 'companyName', type: 'companyName', x: 50, y: 25, width: 70, visible: true, fontSize: 1.1 },
            { id: 'reportTitle', type: 'reportTitle', x: 50, y: 45, width: 75, visible: true, fontSize: 1.6 },
            { id: 'divider', type: 'divider', x: 50, y: 53, width: 30, visible: true },
            { id: 'address', type: 'address', x: 50, y: 62, width: 70, visible: true, fontSize: 1.0 },
            { id: 'date', type: 'date', x: 50, y: 70, width: 50, visible: true, fontSize: 0.85 },
          ]
        }
      },
      content: {
        imagesPerPage: 2,
        imageSize: "large",
        showImageCaptions: true,
        showImageTimestamps: true,
        showConditionBadges: true,
        showItemReferences: true,
        groupImagesBy: "item",
        includeMeters: true,
        includeKeys: true,
        includeDeclarations: true,
        includeChecklist: true
      }
    }
  },
  executive: {
    name: "Executive",
    description: "Dark premium feel with gold accents for luxury properties",
    preview: "executive-preview",
    defaults: {
      branding: {
        primaryColor: "220 20% 15%",
        secondaryColor: "40 20% 97%",
        accentColor: "38 70% 50%",
        fontFamily: "georgia",
        logoHeight: 70
      },
      layout: {
        pageSize: "A4",
        orientation: "portrait",
        margins: { top: 25, right: 22, bottom: 25, left: 22 },
        includeCoverPage: true,
        includeTableOfContents: true,
        includeExecutiveSummary: true,
        includeSignaturePage: true,
        showPageNumbers: true,
        showTenantInitials: true,
        coverPageLayout: {
          elements: [
            { id: 'logo', type: 'logo', x: 50, y: 10, width: 25, visible: true },
            { id: 'companyName', type: 'companyName', x: 50, y: 22, width: 60, visible: true, fontSize: 1.0 },
            { id: 'divider', type: 'divider', x: 50, y: 35, width: 15, visible: true },
            { id: 'reportTitle', type: 'reportTitle', x: 50, y: 45, width: 80, visible: true, fontSize: 1.5 },
            { id: 'address', type: 'address', x: 50, y: 60, width: 65, visible: true, fontSize: 0.95 },
            { id: 'date', type: 'date', x: 50, y: 68, width: 40, visible: true, fontSize: 0.8 },
          ]
        }
      },
      content: {
        imagesPerPage: 3,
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
      }
    }
  },
  elegant: {
    name: "Elegant",
    description: "Warm tones with refined serif typography",
    preview: "elegant-preview",
    defaults: {
      branding: {
        primaryColor: "20 20% 22%",
        secondaryColor: "36 33% 97%",
        accentColor: "32 60% 48%",
        fontFamily: "georgia"
      },
      layout: {
        pageSize: "A4",
        orientation: "portrait",
        margins: { top: 28, right: 22, bottom: 28, left: 22 },
        includeCoverPage: true,
        includeTableOfContents: true,
        includeExecutiveSummary: true,
        includeSignaturePage: true,
        showPageNumbers: true,
        showTenantInitials: true
      },
      content: {
        imagesPerPage: 3,
        imageSize: "medium",
        showImageCaptions: true,
        showImageTimestamps: false,
        showConditionBadges: true,
        showItemReferences: true,
        groupImagesBy: "room",
        includeMeters: true,
        includeKeys: true,
        includeDeclarations: true,
        includeChecklist: true
      }
    }
  },
  bold: {
    name: "Bold",
    description: "High contrast with strong visual hierarchy",
    preview: "bold-preview",
    defaults: {
      branding: {
        primaryColor: "0 0% 5%",
        secondaryColor: "0 0% 97%",
        accentColor: "348 83% 47%",
        fontFamily: "arial"
      },
      layout: {
        pageSize: "A4",
        orientation: "portrait",
        margins: { top: 18, right: 15, bottom: 18, left: 15 },
        includeCoverPage: true,
        includeTableOfContents: false,
        includeExecutiveSummary: true,
        includeSignaturePage: true,
        showPageNumbers: true,
        showTenantInitials: false
      },
      content: {
        imagesPerPage: 6,
        imageSize: "small",
        showImageCaptions: true,
        showImageTimestamps: true,
        showConditionBadges: true,
        showItemReferences: false,
        groupImagesBy: "room",
        includeMeters: true,
        includeKeys: true,
        includeDeclarations: false,
        includeChecklist: true
      }
    }
  },
  detailed: {
    name: "Detailed",
    description: "Maximum detail per item with comprehensive layout",
    preview: "detailed-preview",
    defaults: {
      branding: {
        primaryColor: "210 40% 20%",
        secondaryColor: "210 20% 98%",
        accentColor: "210 100% 45%",
        fontFamily: "arial"
      },
      layout: {
        pageSize: "A4",
        orientation: "portrait",
        margins: { top: 20, right: 15, bottom: 20, left: 15 },
        includeCoverPage: true,
        includeTableOfContents: true,
        includeExecutiveSummary: true,
        includeSignaturePage: true,
        showPageNumbers: true,
        showTenantInitials: true
      },
      content: {
        imagesPerPage: 2,
        imageSize: "large",
        showImageCaptions: true,
        showImageTimestamps: true,
        showConditionBadges: true,
        showItemReferences: true,
        groupImagesBy: "item",
        includeMeters: true,
        includeKeys: true,
        includeDeclarations: true,
        includeChecklist: true
      }
    }
  }
};

// Default preferences
export const DEFAULT_PREFERENCES: TemplatePreferences = {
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
    margins: { top: 25, right: 20, bottom: 25, left: 20 },
    includeCoverPage: true,
    includeTableOfContents: true,
    includeExecutiveSummary: true,
    includeSignaturePage: true,
    showPageNumbers: true,
    showTenantInitials: true,
    coverPageLayout: {
      elements: [...DEFAULT_COVER_ELEMENTS]
    }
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
  }
};

// Helper to merge theme defaults with custom preferences
export function applyTheme(
  theme: TemplateTheme, 
  customizations?: Partial<TemplatePreferences>
): TemplatePreferences {
  const themeDefaults = TEMPLATE_THEMES[theme].defaults;
  return {
    version: "1.0",
    theme,
    branding: {
      ...DEFAULT_PREFERENCES.branding,
      ...themeDefaults.branding,
      ...customizations?.branding
    },
    layout: {
      ...DEFAULT_PREFERENCES.layout,
      ...themeDefaults.layout,
      ...customizations?.layout
    },
    content: {
      ...DEFAULT_PREFERENCES.content,
      ...themeDefaults.content,
      ...customizations?.content
    }
  };
}
