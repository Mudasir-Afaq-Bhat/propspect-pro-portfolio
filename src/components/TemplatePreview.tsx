import { TemplatePreferences, TEMPLATE_THEMES, DEFAULT_COVER_ELEMENTS, DEFAULT_PAGE_LAYOUTS, CoverPageElement, ReportPageType } from '@/types/templatePreferences';
import { Card } from '@/components/ui/card';
import { Image as ImageIcon } from 'lucide-react';

interface TemplatePreviewProps {
  preferences: TemplatePreferences;
  templateName?: string;
  activePage?: ReportPageType;
}

export const TemplatePreview = ({ preferences, templateName, activePage = 'cover' }: TemplatePreviewProps) => {
  const { branding, layout, content } = preferences;
  const logoHeight = branding.logoHeight || 60;
  const borderStyle = layout.borderStyle || 'none';

  const getFontFamily = () => {
    switch (branding.fontFamily) {
      case 'times': return 'Times New Roman, serif';
      case 'georgia': return 'Georgia, serif';
      case 'roboto': return 'Roboto, sans-serif';
      case 'arial': return 'Arial, sans-serif';
      default: return 'Helvetica, Arial, sans-serif';
    }
  };

  const getPageElements = (pageType: ReportPageType): CoverPageElement[] => {
    if (pageType === 'cover') {
      return layout.coverPageLayout?.elements || [...DEFAULT_COVER_ELEMENTS];
    }
    return layout.pageLayouts?.[pageType]?.elements || [...DEFAULT_PAGE_LAYOUTS[pageType].elements];
  };

  const elements = getPageElements(activePage);
  const fontFamily = getFontFamily();

  // Scale factor: preview is ~280px wide vs editor's 380px = ~0.74x
  const SCALE = 0.74;

  const renderElementContent = (el: CoverPageElement) => {
    const elColor = el.color ? `hsl(${el.color})` : `hsl(${branding.primaryColor})`;
    const textAlign = el.textAlign || 'center';
    const fontWeight = el.fontWeight || 'normal';

    switch (el.type) {
      case 'logo':
        return branding.logoUrl ? (
          <img src={branding.logoUrl} alt="Logo" style={{ height: `${logoHeight * 0.4 * SCALE}px` }} className="w-auto object-contain pointer-events-none" draggable={false} />
        ) : (
          <div className="rounded flex items-center justify-center text-white" style={{ backgroundColor: elColor, height: `${logoHeight * 0.4 * SCALE}px`, minWidth: `${60 * SCALE}px`, fontSize: `${8 * SCALE}px`, padding: `${SCALE * 4}px ${SCALE * 12}px` }}>
            {branding.companyName || 'LOGO'}
          </div>
        );
      case 'companyName':
        return (
          <div style={{ textAlign, fontFamily }}>
            <div style={{ color: elColor, fontSize: `${(el.fontSize || 1) * 10 * SCALE}px`, fontWeight: el.fontWeight === 'bold' ? 700 : 500 }}>{el.customText || branding.companyName || 'Company Name'}</div>
            {(branding.companyPhone || branding.companyEmail || branding.companyWebsite) && (
              <div className="mt-0.5 space-y-0" style={{ fontSize: `${(el.fontSize || 1) * 6 * SCALE}px`, color: '#666' }}>
                {branding.companyPhone && <div>{branding.companyPhone}</div>}
                {branding.companyEmail && <div>{branding.companyEmail}</div>}
                {branding.companyWebsite && <div>{branding.companyWebsite}</div>}
              </div>
            )}
          </div>
        );
      case 'contactDetails':
        return (
          <div style={{ textAlign: el.textAlign || 'right', fontFamily, fontSize: `${(el.fontSize || 0.7) * 10 * SCALE}px`, color: elColor }}>
            {branding.companyPhone && <div>t: {branding.companyPhone}</div>}
            {branding.companyEmail && <div>{branding.companyEmail}</div>}
            {branding.companyWebsite && <div>{branding.companyWebsite}</div>}
            {!branding.companyPhone && !branding.companyEmail && !branding.companyWebsite && (
              <>
                <div>t: +44 20 1234 5678</div>
                <div>info@company.com</div>
                <div>www.company.com</div>
              </>
            )}
          </div>
        );
      case 'reportTitle':
        return <div style={{ color: elColor, fontSize: `${(el.fontSize || 1.4) * 10 * SCALE}px`, fontWeight: 700, textAlign, letterSpacing: '0.5px', fontFamily }}>{el.customText || 'Inventory & Check In Report'}</div>;
      case 'divider':
        return <div className="h-0.5 w-full" style={{ backgroundColor: el.color ? `hsl(${el.color})` : `hsl(${branding.accentColor})` }} />;
      case 'propertyPhoto':
        return (
          <div className="w-full h-full bg-gray-200 rounded flex items-center justify-center border border-gray-300">
            <div className="text-center">
              <ImageIcon className="h-3 w-3 text-gray-400 mx-auto mb-0.5" />
              <div style={{ fontSize: `${6 * SCALE}px` }} className="text-gray-400">Property Photo</div>
            </div>
          </div>
        );
      case 'address':
        return (
          <div style={{ color: el.color ? `hsl(${el.color})` : '#444', fontSize: `${(el.fontSize || 0.9) * 10 * SCALE}px`, textAlign, fontFamily, fontWeight: el.fontWeight === 'bold' ? 700 : 500, lineHeight: 1.5 }}>
            {(el.customText || 'Flat 9 Middleton House\nCauston Street\nLondon\nSW1P 4AS').split('\n').map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
        );
      case 'preparedBy':
        return <div style={{ color: el.color ? `hsl(${el.color})` : '#444', fontSize: `${(el.fontSize || 0.8) * 10 * SCALE}px`, textAlign, fontFamily, fontWeight }}>{el.customText || 'Prepared by: Clerk Name'}</div>;
      case 'date':
        return <div style={{ color: el.color ? `hsl(${el.color})` : '#444', fontSize: `${(el.fontSize || 0.8) * 10 * SCALE}px`, textAlign, fontFamily, fontWeight }}>{el.customText || `Prepared on: ${new Date().toLocaleDateString()}`}</div>;
      case 'pageHeader': {
        const headerLabel = el.customText || (el.label?.includes('Company Name')
          ? el.label.replace('Company Name', branding.companyName || 'Company Name')
          : (el.label || 'Page Header'));
        return <div style={{ color: elColor, fontSize: `${(el.fontSize || 1.2) * 10 * SCALE}px`, fontWeight: 700, fontFamily, borderBottom: `2px solid hsl(${branding.accentColor})`, paddingBottom: `${4 * SCALE}px` }}>{headerLabel}</div>;
      }
      case 'tocList':
        return (
          <div className="space-y-1" style={{ fontSize: `${9 * SCALE}px`, fontFamily }}>
            {['1. Living Room .............. 3', '2. Kitchen ................... 5', '3. Bedroom 1 ................ 7', '4. Bedroom 2 ................ 9', '5. Bathroom ................. 11'].map((line, i) => (
              <div key={i} className="text-gray-600">{line}</div>
            ))}
          </div>
        );
      case 'roomTitle':
        return (
          <div className="w-full h-full flex items-center rounded" style={{ backgroundColor: el.color ? `hsl(${el.color})` : `hsl(${branding.primaryColor})`, padding: `${2 * SCALE}px ${6 * SCALE}px` }}>
            <span style={{ color: 'white', fontSize: `${(el.fontSize || 1.1) * 10 * SCALE}px`, fontWeight: 700, fontFamily, textTransform: 'uppercase', letterSpacing: '0.3px' }}>
              {el.customText || 'LIVING ROOM'}
            </span>
          </div>
        );
      case 'itemsTable':
        return (
          <div style={{ fontSize: `${8 * SCALE}px`, fontFamily }} className="space-y-0.5">
            <div className="grid grid-cols-3 gap-1 font-semibold border-b pb-0.5" style={{ borderColor: `hsl(${branding.primaryColor} / 0.2)`, color: elColor }}>
              <span>Item</span><span>Condition</span><span>Notes</span>
            </div>
            {['Walls', 'Ceiling', 'Flooring', 'Windows'].map(item => (
              <div key={item} className="grid grid-cols-3 gap-1 text-gray-600">
                <span>{item}</span>
                <span className="text-white inline-block w-fit rounded" style={{ backgroundColor: `hsl(${branding.accentColor})`, fontSize: `${7 * SCALE}px`, padding: `0 ${SCALE * 4}px` }}>Good</span>
                <span className="text-gray-400">Clean, no marks</span>
              </div>
            ))}
          </div>
        );
      case 'imageGrid':
        return (
          <div className="grid grid-cols-3 gap-1">
            {[1, 2, 3].map(i => (
              <div key={i} className="bg-gray-200 rounded aspect-video flex items-center justify-center">
                <ImageIcon className="h-2 w-2 text-gray-400" />
              </div>
            ))}
          </div>
        );
      case 'checklistTable':
        return (
          <div style={{ fontSize: `${8 * SCALE}px`, fontFamily }} className="space-y-1">
            {[
              { label: 'Smoke Detectors', value: '2 fitted, working' },
              { label: 'Carbon Monoxide', value: 'Fitted, tested' },
              { label: 'Fire Alarm', value: 'Working' },
              { label: 'Heating', value: 'Gas, working' },
            ].map((row, i) => (
              <div key={i} className="grid grid-cols-2 gap-2 py-0.5" style={{ borderBottom: `1px solid hsl(${branding.primaryColor} / 0.1)` }}>
                <span className="font-medium" style={{ color: elColor }}>{row.label}</span>
                <span className="text-gray-600">{row.value}</span>
              </div>
            ))}
          </div>
        );
      case 'declarationText':
        return <div style={{ fontSize: `${7 * SCALE}px`, fontFamily }} className="text-gray-500 leading-relaxed">{el.customText || 'The clerk confirms that this inventory was prepared with reasonable care...'}</div>;
      case 'signatureBlock':
        return (
          <div className="flex gap-2" style={{ fontFamily }}>
            <div className="flex-1 space-y-1">
              <div style={{ fontSize: `${8 * SCALE}px` }} className="font-semibold" {...{ style: { color: elColor, fontSize: `${8 * SCALE}px` } }}>Tenant Signature</div>
              <div className="border-b-2 border-dashed" style={{ height: `${8 * SCALE}px`, borderColor: `hsl(${branding.primaryColor} / 0.3)` }} />
              <div style={{ fontSize: `${7 * SCALE}px` }} className="text-gray-400">Name: ________</div>
            </div>
            <div className="flex-1 space-y-1">
              <div style={{ color: elColor, fontSize: `${8 * SCALE}px` }} className="font-semibold">Clerk Signature</div>
              <div className="border-b-2 border-dashed" style={{ height: `${8 * SCALE}px`, borderColor: `hsl(${branding.primaryColor} / 0.3)` }} />
              <div style={{ fontSize: `${7 * SCALE}px` }} className="text-gray-400">Name: ________</div>
            </div>
          </div>
        );
      case 'customText':
        return <div style={{ fontSize: `${8 * SCALE}px`, fontFamily, textAlign, fontWeight, color: el.color ? `hsl(${el.color})` : undefined }}>{el.customText || el.label || 'Custom text block'}</div>;
      case 'conditionGuide':
        return (
          <div className="space-y-0.5" style={{ fontFamily }}>
            <div style={{ fontSize: `${8 * SCALE}px`, color: elColor }} className="font-semibold">Condition Rating Guide</div>
            {[
              { label: 'NEW', color: '#34a853', desc: 'Brand new, unused' },
              { label: 'GOOD', color: '#4caf50', desc: 'Well maintained' },
              { label: 'FAIR', color: '#e6a117', desc: 'Some wear and tear' },
              { label: 'POOR', color: '#cc3333', desc: 'Needs repair' },
            ].map((r, i) => (
              <div key={i} className="flex items-center gap-0.5">
                <span className="text-white rounded" style={{ backgroundColor: r.color, fontSize: `${6 * SCALE}px`, padding: `0 ${SCALE * 4}px` }}>{r.label}</span>
                <span className="text-gray-500" style={{ fontSize: `${6 * SCALE}px` }}>{r.desc}</span>
              </div>
            ))}
          </div>
        );
      case 'propertyTable':
        return (
          <div style={{ fontSize: `${7 * SCALE}px`, fontFamily }} className="space-y-0.5">
            <div style={{ fontSize: `${8 * SCALE}px`, color: elColor }} className="font-semibold mb-1">Property Details</div>
            {[
              ['Address', 'Flat 9 Middleton House, London'],
              ['Type', 'Residential'],
              ['Bedrooms', '2'],
              ['Bathrooms', '1'],
              ['Furnishing', 'Furnished'],
            ].map(([k, v], i) => (
              <div key={i} className="grid grid-cols-2 gap-1" style={{ borderBottom: `1px solid hsl(${branding.primaryColor} / 0.1)` }}>
                <span className="font-medium" style={{ color: elColor }}>{k}</span>
                <span className="text-gray-600">{v}</span>
              </div>
            ))}
          </div>
        );
      case 'inspectionTable':
        return (
          <div style={{ fontSize: `${7 * SCALE}px`, fontFamily }} className="space-y-0.5">
            <div style={{ fontSize: `${8 * SCALE}px`, color: elColor }} className="font-semibold mb-1">Inspection Details</div>
            {[
              ['Report #', '#12345678'],
              ['Type', 'Check-In'],
              ['Date', new Date().toLocaleDateString()],
              ['Inspector', 'Clerk Name'],
              ['Status', 'Draft'],
            ].map(([k, v], i) => (
              <div key={i} className="grid grid-cols-2 gap-1" style={{ borderBottom: `1px solid hsl(${branding.primaryColor} / 0.1)` }}>
                <span className="font-medium" style={{ color: elColor }}>{k}</span>
                <span className="text-gray-600">{v}</span>
              </div>
            ))}
          </div>
        );
      case 'keysTable':
        return (
          <div style={{ fontSize: `${7 * SCALE}px`, fontFamily }} className="space-y-0.5">
            <div className="grid grid-cols-2 gap-1 font-semibold border-b pb-0.5" style={{ borderColor: `hsl(${branding.primaryColor} / 0.2)`, color: elColor }}>
              <span>Description</span><span>Quantity</span>
            </div>
            {['Front Door Key', 'Back Door Key', 'Mailbox Key'].map((key, i) => (
              <div key={i} className="grid grid-cols-2 gap-1 text-gray-600">
                <span>{key}</span><span>2</span>
              </div>
            ))}
          </div>
        );
      case 'metersTable':
        return (
          <div style={{ fontSize: `${7 * SCALE}px`, fontFamily }} className="space-y-0.5">
            <div className="grid grid-cols-3 gap-1 font-semibold border-b pb-0.5" style={{ borderColor: `hsl(${branding.primaryColor} / 0.2)`, color: elColor }}>
              <span>Type</span><span>Reading</span><span>Unit</span>
            </div>
            {[
              ['Electricity', '12345', 'kWh'],
              ['Gas', '6789', 'm³'],
              ['Water', '456', 'm³'],
            ].map(([type, reading, unit], i) => (
              <div key={i} className="grid grid-cols-3 gap-1 text-gray-600">
                <span>{type}</span><span>{reading}</span><span>{unit}</span>
              </div>
            ))}
          </div>
        );
      default:
        return null;
    }
  };

  // Border rendering — exactly mirrors CoverPageEditor's renderBorder, scaled for preview
  const renderBorder = () => {
    const color = `hsl(${branding.primaryColor})`;
    const accent = `hsl(${branding.accentColor})`;
    switch (borderStyle) {
      case 'filigree':
        return (
          <>
            <div className="absolute inset-3 border rounded pointer-events-none" style={{ borderColor: color }} />
            {[
              { top: 4, left: 4, rotate: '0deg' },
              { top: 4, right: 4, rotate: '90deg' },
              { bottom: 4, right: 4, rotate: '180deg' },
              { bottom: 4, left: 4, rotate: '270deg' },
            ].map((pos, i) => (
              <svg key={i} className="absolute pointer-events-none" style={{ ...pos, width: 30, height: 30, transform: `rotate(${pos.rotate})` }} viewBox="0 0 50 50">
                <path d="M2,2 Q2,25 15,25 Q2,25 2,38" fill="none" stroke={color} strokeWidth="2" />
                <path d="M2,2 Q25,2 25,15 Q25,2 38,2" fill="none" stroke={color} strokeWidth="2" />
                <circle cx="6" cy="6" r="2" fill={accent} />
              </svg>
            ))}
          </>
        );
      case 'cornerAccent':
        return (
          <>
            {[
              { top: 6, left: 6 },
              { top: 6, right: 6 },
              { bottom: 6, right: 6 },
              { bottom: 6, left: 6 },
            ].map((pos, i) => (
              <svg key={i} className="absolute pointer-events-none" style={{ ...pos, width: 24, height: 24, transform: `rotate(${i * 90}deg)` }} viewBox="0 0 40 40">
                <path d="M0,40 L0,0 L40,0" fill="none" stroke={color} strokeWidth="4" strokeLinecap="square" />
              </svg>
            ))}
            <div className="absolute inset-5 border pointer-events-none" style={{ borderColor: color, borderWidth: '0.5px', opacity: 0.3 }} />
          </>
        );
      case 'tiledMosaic':
        return (
          <>
            <div className="absolute inset-2 pointer-events-none" style={{ border: `3px solid ${color}` }} />
            <div className="absolute inset-[11px] pointer-events-none" style={{ border: `1px solid ${color}`, opacity: 0.4 }} />
          </>
        );
      case 'boldFrame':
        return (
          <>
            <div className="absolute inset-2 pointer-events-none" style={{ border: `4px solid ${color}` }} />
            <div className="absolute inset-[14px] pointer-events-none" style={{ border: `1px solid ${accent}` }} />
          </>
        );
      case 'swooshWave':
        return (
          <>
            <div className="absolute inset-2 border-2 rounded pointer-events-none" style={{ borderColor: color }} />
            <svg className="absolute bottom-0 right-0 pointer-events-none" width="45%" height="35%" viewBox="0 0 200 150" preserveAspectRatio="none">
              <defs>
                <linearGradient id="preview-swoosh-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" style={{ stopColor: accent, stopOpacity: 0.6 }} />
                  <stop offset="100%" style={{ stopColor: color, stopOpacity: 0.9 }} />
                </linearGradient>
              </defs>
              <path d="M200,150 L200,40 Q180,60 140,70 Q80,85 60,100 Q30,120 0,150 Z" fill="url(#preview-swoosh-grad)" />
              <path d="M200,150 L200,70 Q170,85 130,95 Q70,110 40,130 Q20,140 0,150 Z" fill={color} opacity="0.4" />
              <path d="M200,150 L200,100 Q180,110 150,118 Q100,130 60,140 Q30,148 0,150 Z" fill={color} opacity="0.2" />
            </svg>
          </>
        );
      default:
        return null;
    }
  };

  return (
    <Card className="p-4 bg-white dark:bg-zinc-900 overflow-hidden">
      <div className="text-xs font-medium text-muted-foreground mb-2">Preview</div>
      <div
        className="relative border rounded-lg overflow-hidden mx-auto"
        style={{
          aspectRatio: layout.orientation === 'portrait' ? '210/297' : '297/210',
          maxHeight: '400px',
          backgroundColor: `hsl(${branding.secondaryColor})`,
        }}
      >
        {/* Border decorations — same as editor */}
        {renderBorder()}

        {elements.filter(el => el.visible).map((el) => (
          <div
            key={el.id}
            style={{
              position: 'absolute',
              left: `${el.x}%`,
              top: `${el.y}%`,
              transform: 'translate(-50%, -50%)',
              width: `${el.width}%`,
              height: el.height ? `${el.height}%` : 'auto',
              overflow: 'hidden',
              fontFamily,
            }}
          >
            {renderElementContent(el)}
          </div>
        ))}

        {/* Footer */}
        <div className="absolute bottom-2 left-0 right-0 text-center text-gray-400" style={{ fontSize: `${6 * SCALE}px` }}>
          {templateName || 'Template Preview'} • {TEMPLATE_THEMES[preferences.theme].name} Theme
        </div>
      </div>

      {/* Preview Labels */}
      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        <span className="px-2 py-1 bg-muted rounded">{TEMPLATE_THEMES[preferences.theme].name}</span>
        <span className="px-2 py-1 bg-muted rounded">{layout.pageSize} {layout.orientation}</span>
        <span className="px-2 py-1 bg-muted rounded">{content.imagesPerPage} images/page</span>
        {layout.includeCoverPage && <span className="px-2 py-1 bg-muted rounded">Cover</span>}
        {layout.includeTableOfContents && <span className="px-2 py-1 bg-muted rounded">TOC</span>}
      </div>
    </Card>
  );
};
