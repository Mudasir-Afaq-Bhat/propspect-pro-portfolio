import { useState, useCallback, useRef, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  RotateCcw, Eye, EyeOff, ChevronLeft, ChevronRight,
  Bold, AlignLeft, AlignCenter, AlignRight, Palette,
  Type, Image as ImageIcon, Plus, Trash2
} from 'lucide-react';
import { Rnd } from 'react-rnd';
import {
  CoverPageElement,
  CoverPageLayout,
  PageLayout,
  ReportPageType,
  PageElementType,
  BorderStyle,
  DEFAULT_COVER_ELEMENTS,
  DEFAULT_PAGE_LAYOUTS,
  TemplatePreferences
} from '@/types/templatePreferences';

interface CoverPageEditorProps {
  preferences: TemplatePreferences;
  onLayoutChange: (layout: CoverPageLayout) => void;
  onPageLayoutChange?: (pageType: ReportPageType, layout: PageLayout) => void;
  onActivePageChange?: (page: ReportPageType) => void;
  onPreferencesChange?: (prefs: TemplatePreferences) => void;
}

const ELEMENT_LABELS: Record<PageElementType, string> = {
  logo: 'Logo',
  companyName: 'Company Name',
  contactDetails: 'Contact Details',
  reportTitle: 'Report Title',
  address: 'Property Address',
  date: 'Report Date',
  divider: 'Divider Line',
  propertyPhoto: 'Property Photo',
  preparedBy: 'Prepared By',
  tocTitle: 'TOC Title',
  tocList: 'Contents List',
  pageHeader: 'Page Header',
  roomTitle: 'Room Title',
  itemsTable: 'Items Table',
  imageGrid: 'Image Grid',
  checklistTable: 'Checklist Table',
  signatureBlock: 'Signature Block',
  declarationText: 'Declaration Text',
  customText: 'Custom Text',
  conditionGuide: 'Condition Guide',
  propertyTable: 'Property Details',
  inspectionTable: 'Inspection Details',
  keysTable: 'Keys Table',
  metersTable: 'Meters Table',
};

const PAGES: { key: ReportPageType; label: string }[] = [
  { key: 'cover', label: 'Cover Page' },
  { key: 'disclaimer', label: 'Disclaimer' },
  { key: 'toc', label: 'Table of Contents' },
  { key: 'propertyOverview', label: 'Property Overview' },
  { key: 'checklist', label: 'Checklist' },
  { key: 'content', label: 'Content Page' },
  { key: 'keys', label: 'Keys' },
  { key: 'meters', label: 'Meter Readings' },
  { key: 'signatures', label: 'Signatures' },
];

const BORDER_STYLES: { value: BorderStyle; label: string; description: string }[] = [
  { value: 'none', label: 'None', description: 'No border' },
  { value: 'filigree', label: 'Filigree', description: 'Ornamental corner flourishes' },
  { value: 'cornerAccent', label: 'Corner Accent', description: 'Bold corner brackets' },
  { value: 'tiledMosaic', label: 'Tiled', description: 'Repeating geometric pattern' },
  { value: 'boldFrame', label: 'Bold Frame', description: 'Thick outer + thin inner' },
  { value: 'swooshWave', label: 'Wave', description: 'Decorative wave accent' },
];

// Editable text element types
const EDITABLE_TEXT_TYPES: PageElementType[] = [
  'companyName', 'contactDetails', 'reportTitle', 'address', 'date',
  'preparedBy', 'pageHeader', 'roomTitle', 'declarationText', 'customText',
];

export const CoverPageEditor = ({ preferences, onLayoutChange, onPageLayoutChange, onActivePageChange, onPreferencesChange }: CoverPageEditorProps) => {
  const { branding, layout } = preferences;
  const [pageIndex, setPageIndex] = useState(0);
  const [selectedElement, setSelectedElement] = useState<string | null>(null);
  const [editingElement, setEditingElement] = useState<string | null>(null);
  const editInputRef = useRef<HTMLInputElement>(null);

  const activePage = PAGES[pageIndex].key;

  const handlePageChange = (delta: number) => {
    const next = Math.max(0, Math.min(PAGES.length - 1, pageIndex + delta));
    setPageIndex(next);
    setSelectedElement(null);
    setEditingElement(null);
    onActivePageChange?.(PAGES[next].key);
  };

  useEffect(() => {
    if (editingElement && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [editingElement]);

  const getPageElements = useCallback((pageType: ReportPageType): CoverPageElement[] => {
    if (pageType === 'cover') {
      return layout.coverPageLayout?.elements || [...DEFAULT_COVER_ELEMENTS];
    }
    return layout.pageLayouts?.[pageType]?.elements || [...DEFAULT_PAGE_LAYOUTS[pageType].elements];
  }, [layout]);

  const elements = getPageElements(activePage);

  const updateElements = useCallback((updatedElements: CoverPageElement[]) => {
    if (activePage === 'cover') {
      onLayoutChange({ elements: updatedElements });
    } else {
      onPageLayoutChange?.(activePage, { elements: updatedElements });
    }
  }, [activePage, onLayoutChange, onPageLayoutChange]);

  const updateElement = useCallback((elementId: string, updates: Partial<CoverPageElement>) => {
    const updated = elements.map(el =>
      el.id === elementId ? { ...el, ...updates } : el
    );
    updateElements(updated);
  }, [elements, updateElements]);

  const toggleVisibility = (elementId: string) => {
    updateElement(elementId, { visible: !elements.find(e => e.id === elementId)?.visible });
  };

  const deleteElement = (elementId: string) => {
    updateElements(elements.filter(el => el.id !== elementId));
    if (selectedElement === elementId) setSelectedElement(null);
    if (editingElement === elementId) setEditingElement(null);
  };

  const addCustomText = () => {
    const newEl: CoverPageElement = {
      id: `custom-${Date.now()}`,
      type: 'customText',
      x: 50,
      y: 50,
      width: 40,
      height: 6,
      visible: true,
      fontSize: 0.8,
      customText: 'Custom text',
      textAlign: 'center',
    };
    updateElements([...elements, newEl]);
    setSelectedElement(newEl.id);
  };

  const addImageBox = () => {
    const newEl: CoverPageElement = {
      id: `image-${Date.now()}`,
      type: 'propertyPhoto',
      x: 50,
      y: 50,
      width: 35,
      height: 22,
      visible: true,
    };
    updateElements([...elements, newEl]);
    setSelectedElement(newEl.id);
  };

  const resetLayout = () => {
    if (activePage === 'cover') {
      onLayoutChange({ elements: [...DEFAULT_COVER_ELEMENTS] });
    } else {
      onPageLayoutChange?.(activePage, { elements: [...DEFAULT_PAGE_LAYOUTS[activePage].elements] });
    }
    setSelectedElement(null);
    setEditingElement(null);
  };

  const updateBorderStyle = (borderStyle: BorderStyle) => {
    onPreferencesChange?.({
      ...preferences,
      layout: { ...preferences.layout, borderStyle }
    });
  };

  const getFontFamily = () => {
    switch (branding.fontFamily) {
      case 'times': return 'Times New Roman, serif';
      case 'georgia': return 'Georgia, serif';
      case 'roboto': return 'Roboto, sans-serif';
      case 'arial': return 'Arial, sans-serif';
      default: return 'Helvetica, Arial, sans-serif';
    }
  };

  const logoHeight = branding.logoHeight || 60;
  const borderStyle = layout.borderStyle || 'none';
  const selectedEl = elements.find(e => e.id === selectedElement);

  const getElementText = (el: CoverPageElement): string => {
    if (el.customText) return el.customText;
    switch (el.type) {
      case 'companyName': return branding.companyName || 'Company Name';
      case 'reportTitle': return 'Inventory & Check In Report';
      case 'address': return 'Flat 9 Middleton House\nCauston Street\nLondon, SW1P 4AS';
      case 'preparedBy': return 'Prepared by: Clerk Name';
      case 'date': return `Prepared on: ${new Date().toLocaleDateString()}`;
      case 'pageHeader': return el.label || 'Page Header';
      case 'roomTitle': return 'Living Room';
      case 'declarationText': return 'The clerk confirms that this inventory was prepared with reasonable care...';
      case 'customText': return el.label || 'Custom text block';
      case 'contactDetails': return `t: ${branding.companyPhone || '+44 20 1234 5678'}\n${branding.companyEmail || 'info@company.com'}\n${branding.companyWebsite || 'www.company.com'}`;
      default: return '';
    }
  };

  const renderElementContent = (el: CoverPageElement) => {
    const fontFamily = getFontFamily();
    const elColor = el.color ? `hsl(${el.color})` : `hsl(${branding.primaryColor})`;
    const textAlign = el.textAlign || 'center';
    const fontWeight = el.fontWeight || 'normal';

    // If editing this element, show input
    if (editingElement === el.id && EDITABLE_TEXT_TYPES.includes(el.type)) {
      return (
        <input
          ref={editInputRef}
          className="w-full h-full bg-transparent border-none outline-none text-inherit"
          style={{ fontSize: `${(el.fontSize || 1) * 10}px`, fontFamily, textAlign, fontWeight, color: elColor }}
          defaultValue={getElementText(el)}
          onBlur={(e) => {
            updateElement(el.id, { customText: e.target.value });
            setEditingElement(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              updateElement(el.id, { customText: (e.target as HTMLInputElement).value });
              setEditingElement(null);
            }
            if (e.key === 'Escape') setEditingElement(null);
          }}
          onClick={(e) => e.stopPropagation()}
        />
      );
    }

    switch (el.type) {
      case 'logo':
        return branding.logoUrl ? (
          <img src={branding.logoUrl} alt="Logo" style={{ height: `${logoHeight * 0.4}px` }} className="w-auto object-contain pointer-events-none" draggable={false} />
        ) : (
          <div className="rounded flex items-center justify-center text-white text-[8px] px-3 py-1" style={{ backgroundColor: elColor, height: `${logoHeight * 0.4}px`, minWidth: '60px' }}>
            {branding.companyName || 'LOGO'}
          </div>
        );
      case 'companyName':
        return (
          <div style={{ textAlign, fontFamily }}>
            <div style={{ color: elColor, fontSize: `${(el.fontSize || 1) * 10}px`, fontWeight: el.fontWeight === 'bold' ? 700 : 500 }}>{el.customText || branding.companyName || 'Company Name'}</div>
            {(branding.companyPhone || branding.companyEmail || branding.companyWebsite) && (
              <div className="mt-0.5 space-y-0" style={{ fontSize: `${(el.fontSize || 1) * 6}px`, color: '#666' }}>
                {branding.companyPhone && <div>{branding.companyPhone}</div>}
                {branding.companyEmail && <div>{branding.companyEmail}</div>}
                {branding.companyWebsite && <div>{branding.companyWebsite}</div>}
              </div>
            )}
          </div>
        );
      case 'contactDetails':
        return (
          <div style={{ textAlign: el.textAlign || 'right', fontFamily, fontSize: `${(el.fontSize || 0.7) * 10}px`, color: elColor }}>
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
        return <div style={{ color: elColor, fontSize: `${(el.fontSize || 1.4) * 10}px`, fontWeight: el.fontWeight === 'bold' ? 700 : 700, textAlign, letterSpacing: '0.5px', fontFamily }}>{el.customText || 'Inventory & Check In Report'}</div>;
      case 'divider':
        return <div className="h-0.5 w-full" style={{ backgroundColor: el.color ? `hsl(${el.color})` : `hsl(${branding.accentColor})` }} />;
      case 'propertyPhoto':
        return (
          <div className="w-full h-full bg-gray-200 rounded flex items-center justify-center border border-gray-300">
            <div className="text-center">
              <ImageIcon className="h-5 w-5 text-gray-400 mx-auto mb-0.5" />
              <div className="text-[6px] text-gray-400">Property Photo</div>
            </div>
          </div>
        );
      case 'address':
        return (
          <div style={{ color: el.color ? `hsl(${el.color})` : '#444', fontSize: `${(el.fontSize || 0.9) * 10}px`, textAlign, fontFamily, fontWeight: el.fontWeight === 'bold' ? 700 : 500, lineHeight: 1.5 }}>
            {(el.customText || 'Flat 9 Middleton House\nCauston Street\nLondon\nSW1P 4AS').split('\n').map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
        );
      case 'preparedBy':
        return <div style={{ color: el.color ? `hsl(${el.color})` : '#444', fontSize: `${(el.fontSize || 0.8) * 10}px`, textAlign, fontFamily, fontWeight }}>{el.customText || 'Prepared by: Clerk Name'}</div>;
      case 'date':
        return <div style={{ color: el.color ? `hsl(${el.color})` : '#444', fontSize: `${(el.fontSize || 0.8) * 10}px`, textAlign, fontFamily, fontWeight }}>{el.customText || `Prepared on: ${new Date().toLocaleDateString()}`}</div>;
      case 'pageHeader': {
        const headerLabel = el.customText || (el.label?.includes('Company Name')
          ? el.label.replace('Company Name', branding.companyName || 'Company Name')
          : (el.label || 'Page Header'));
        return <div style={{ color: elColor, fontSize: `${(el.fontSize || 1.2) * 10}px`, fontWeight: 700, fontFamily, borderBottom: `2px solid hsl(${branding.accentColor})`, paddingBottom: '4px' }}>{headerLabel}</div>;
      }
      case 'tocList':
        return (
          <div className="space-y-1.5 text-[9px]" style={{ fontFamily }}>
            {['1. Living Room .............. 3', '2. Kitchen ................... 5', '3. Bedroom 1 ................ 7', '4. Bedroom 2 ................ 9', '5. Bathroom ................. 11'].map((line, i) => (
              <div key={i} className="text-gray-600">{line}</div>
            ))}
          </div>
        );
      case 'roomTitle':
        return (
          <div className="w-full h-full flex items-center rounded" style={{ backgroundColor: el.color ? `hsl(${el.color})` : `hsl(${branding.primaryColor})`, padding: '4px 10px' }}>
            <span style={{ color: 'white', fontSize: `${(el.fontSize || 1.1) * 10}px`, fontWeight: 700, fontFamily, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              {el.customText || 'LIVING ROOM'}
            </span>
          </div>
        );
      case 'itemsTable':
        return (
          <div className="text-[8px] space-y-0.5" style={{ fontFamily }}>
            <div className="grid grid-cols-3 gap-1 font-semibold border-b pb-0.5" style={{ borderColor: `hsl(${branding.primaryColor} / 0.2)`, color: elColor }}>
              <span>Item</span><span>Condition</span><span>Notes</span>
            </div>
            {['Walls', 'Ceiling', 'Flooring', 'Windows'].map(item => (
              <div key={item} className="grid grid-cols-3 gap-1 text-gray-600">
                <span>{item}</span>
                <span className="text-[7px] px-1 rounded text-white inline-block w-fit" style={{ backgroundColor: `hsl(${branding.accentColor})` }}>Good</span>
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
                <ImageIcon className="h-3 w-3 text-gray-400" />
              </div>
            ))}
          </div>
        );
      case 'checklistTable':
        return (
          <div className="text-[8px] space-y-1" style={{ fontFamily }}>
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
        return <div className="text-[7px] text-gray-500 leading-relaxed" style={{ fontFamily }}>{el.customText || 'The clerk confirms that this inventory was prepared with reasonable care...'}</div>;
      case 'signatureBlock':
        return (
          <div className="flex gap-4" style={{ fontFamily }}>
            <div className="flex-1 space-y-2">
              <div className="text-[8px] font-semibold" style={{ color: elColor }}>Tenant Signature</div>
              <div className="border-b-2 border-dashed h-8" style={{ borderColor: `hsl(${branding.primaryColor} / 0.3)` }} />
              <div className="text-[7px] text-gray-400">Name: ________________</div>
            </div>
            <div className="flex-1 space-y-2">
              <div className="text-[8px] font-semibold" style={{ color: elColor }}>Clerk Signature</div>
              <div className="border-b-2 border-dashed h-8" style={{ borderColor: `hsl(${branding.primaryColor} / 0.3)` }} />
              <div className="text-[7px] text-gray-400">Name: ________________</div>
            </div>
          </div>
        );
      case 'customText':
        return <div className="text-[8px] text-gray-600" style={{ fontFamily, textAlign, fontWeight, color: el.color ? `hsl(${el.color})` : undefined }}>{el.customText || el.label || 'Custom text block'}</div>;
      case 'conditionGuide':
        return (
          <div className="space-y-1" style={{ fontFamily }}>
            <div className="text-[8px] font-semibold" style={{ color: elColor }}>Condition Rating Guide</div>
            {[
              { label: 'NEW', color: '#34a853', desc: 'Brand new, unused' },
              { label: 'GOOD', color: '#4caf50', desc: 'Well maintained' },
              { label: 'FAIR', color: '#e6a117', desc: 'Some wear and tear' },
              { label: 'POOR', color: '#cc3333', desc: 'Needs repair' },
            ].map((r, i) => (
              <div key={i} className="flex items-center gap-1">
                <span className="text-[6px] text-white px-1 rounded" style={{ backgroundColor: r.color }}>{r.label}</span>
                <span className="text-[6px] text-gray-500">{r.desc}</span>
              </div>
            ))}
          </div>
        );
      case 'propertyTable':
        return (
          <div className="text-[7px] space-y-0.5" style={{ fontFamily }}>
            <div className="text-[8px] font-semibold mb-1" style={{ color: elColor }}>Property Details</div>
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
          <div className="text-[7px] space-y-0.5" style={{ fontFamily }}>
            <div className="text-[8px] font-semibold mb-1" style={{ color: elColor }}>Inspection Details</div>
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
          <div className="text-[7px] space-y-0.5" style={{ fontFamily }}>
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
          <div className="text-[7px] space-y-0.5" style={{ fontFamily }}>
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
        return <div className="text-[8px] text-gray-400">Unknown element</div>;
    }
  };

  const renderBorder = () => {
    const color = `hsl(${branding.primaryColor})`;
    const accent = `hsl(${branding.accentColor})`;
    switch (borderStyle) {
      case 'filigree':
        return (
          <>
            <div className="absolute inset-3 border rounded pointer-events-none" style={{ borderColor: color }} />
            {/* Corner flourishes */}
            {[
              { top: 4, left: 4, rotate: '0deg' },
              { top: 4, right: 4, rotate: '90deg' },
              { bottom: 4, right: 4, rotate: '180deg' },
              { bottom: 4, left: 4, rotate: '270deg' },
            ].map((pos, i) => (
              <svg key={i} className="absolute pointer-events-none" style={{ ...pos, width: 40, height: 40, transform: `rotate(${pos.rotate})` }} viewBox="0 0 50 50">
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
            {/* Bold corner brackets */}
            {[
              { top: 6, left: 6 },
              { top: 6, right: 6 },
              { bottom: 6, right: 6 },
              { bottom: 6, left: 6 },
            ].map((pos, i) => (
              <svg key={i} className="absolute pointer-events-none" style={{ ...pos, width: 32, height: 32, transform: `rotate(${i * 90}deg)` }} viewBox="0 0 40 40">
                <path d="M0,40 L0,0 L40,0" fill="none" stroke={color} strokeWidth="4" strokeLinecap="square" />
              </svg>
            ))}
            <div className="absolute inset-5 border pointer-events-none" style={{ borderColor: `${color}`, borderWidth: '0.5px', opacity: 0.3 }} />
          </>
        );
      case 'tiledMosaic':
        return (
          <>
            <div className="absolute inset-2 pointer-events-none" style={{ border: `3px solid ${color}` }} />
            <div className="absolute inset-[11px] pointer-events-none" style={{ border: `1px solid ${color}`, opacity: 0.4 }} />
            {/* Top and bottom decorative stripe */}
            <svg className="absolute top-[5px] left-[12px] right-[12px] pointer-events-none" style={{ width: 'calc(100% - 24px)' }} height="5" preserveAspectRatio="none">
              <pattern id="tile-top" width="10" height="5" patternUnits="userSpaceOnUse">
                <rect width="5" height="5" fill={accent} opacity="0.5" />
              </pattern>
              <rect width="100%" height="5" fill="url(#tile-top)" />
            </svg>
            <svg className="absolute bottom-[5px] left-[12px] right-[12px] pointer-events-none" style={{ width: 'calc(100% - 24px)' }} height="5" preserveAspectRatio="none">
              <pattern id="tile-bot" width="10" height="5" patternUnits="userSpaceOnUse">
                <rect width="5" height="5" fill={accent} opacity="0.5" />
              </pattern>
              <rect width="100%" height="5" fill="url(#tile-bot)" />
            </svg>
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
                <linearGradient id="swoosh-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" style={{ stopColor: accent, stopOpacity: 0.6 }} />
                  <stop offset="100%" style={{ stopColor: color, stopOpacity: 0.9 }} />
                </linearGradient>
              </defs>
              <path d="M200,150 L200,40 Q180,60 140,70 Q80,85 60,100 Q30,120 0,150 Z" fill="url(#swoosh-grad)" />
              <path d="M200,150 L200,70 Q170,85 130,95 Q70,110 40,130 Q20,140 0,150 Z" fill={color} opacity="0.4" />
              <path d="M200,150 L200,100 Q180,110 150,118 Q100,130 60,140 Q30,148 0,150 Z" fill={color} opacity="0.2" />
            </svg>
          </>
        );
      default:
        return null;
    }
  };

  // Container dimensions
  const CONTAINER_WIDTH = 380;
  const CONTAINER_HEIGHT = layout.orientation === 'portrait' ? 537 : 380;

  return (
    <div className="space-y-4">
      {/* Page Navigation */}
      <div className="flex items-center justify-between bg-muted/50 rounded-lg p-3">
        <Button
          variant="outline"
          size="sm"
          onClick={() => handlePageChange(-1)}
          disabled={pageIndex === 0}
        >
          <ChevronLeft className="h-4 w-4 mr-1" />
          Previous
        </Button>
        <div className="text-center">
          <div className="text-sm font-medium">{PAGES[pageIndex].label}</div>
          <div className="text-xs text-muted-foreground">Page {pageIndex + 1} of {PAGES.length}</div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => handlePageChange(1)}
          disabled={pageIndex === PAGES.length - 1}
        >
          Next
          <ChevronRight className="h-4 w-4 ml-1" />
        </Button>
      </div>

      {/* Floating Toolbar - shown when element is selected */}
      {selectedEl && (
        <Card className="p-2 flex items-center gap-1 flex-wrap">
          <span className="text-xs text-muted-foreground mr-2 font-medium">{ELEMENT_LABELS[selectedEl.type]}</span>
          
          {EDITABLE_TEXT_TYPES.includes(selectedEl.type) && (
            <>
              {/* Font size */}
              <div className="flex items-center gap-1 border-r pr-2 mr-1">
                <Type className="h-3 w-3 text-muted-foreground" />
                <Input
                  type="number"
                  value={Math.round((selectedEl.fontSize || 1) * 10)}
                  onChange={(e) => updateElement(selectedEl.id, { fontSize: parseInt(e.target.value) / 10 })}
                  className="w-14 h-7 text-xs"
                  min={4}
                  max={30}
                  step={1}
                />
              </div>

              {/* Bold */}
              <Button
                variant={selectedEl.fontWeight === 'bold' ? 'default' : 'ghost'}
                size="sm"
                className="h-7 w-7 p-0"
                onClick={() => updateElement(selectedEl.id, { fontWeight: selectedEl.fontWeight === 'bold' ? 'normal' : 'bold' })}
              >
                <Bold className="h-3.5 w-3.5" />
              </Button>

              {/* Alignment */}
              <div className="flex border-r border-l px-1 mx-1">
                {(['left', 'center', 'right'] as const).map(align => (
                  <Button
                    key={align}
                    variant={selectedEl.textAlign === align ? 'default' : 'ghost'}
                    size="sm"
                    className="h-7 w-7 p-0"
                    onClick={() => updateElement(selectedEl.id, { textAlign: align })}
                  >
                    {align === 'left' && <AlignLeft className="h-3.5 w-3.5" />}
                    {align === 'center' && <AlignCenter className="h-3.5 w-3.5" />}
                    {align === 'right' && <AlignRight className="h-3.5 w-3.5" />}
                  </Button>
                ))}
              </div>

              {/* Color picker */}
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-7 gap-1 px-2">
                    <div className="w-3.5 h-3.5 rounded border" style={{ backgroundColor: selectedEl.color ? `hsl(${selectedEl.color})` : `hsl(${branding.primaryColor})` }} />
                    <Palette className="h-3 w-3" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-56 p-3">
                  <Label className="text-xs mb-2 block">Element Color (HSL)</Label>
                  <Input
                    value={selectedEl.color || branding.primaryColor}
                    onChange={(e) => updateElement(selectedEl.id, { color: e.target.value })}
                    placeholder="222 47% 11%"
                    className="text-xs"
                  />
                  <div className="flex gap-1.5 mt-2">
                    {[branding.primaryColor, branding.accentColor, branding.secondaryColor, '0 0% 20%', '0 0% 45%', '0 0% 0%'].map((c, i) => (
                      <button
                        key={i}
                        className="w-6 h-6 rounded border hover:ring-2 ring-primary/40"
                        style={{ backgroundColor: `hsl(${c})` }}
                        onClick={() => updateElement(selectedEl.id, { color: c })}
                      />
                    ))}
                  </div>
                  <Button variant="link" size="sm" className="mt-1 h-auto p-0 text-xs" onClick={() => updateElement(selectedEl.id, { color: undefined })}>
                    Reset to theme default
                  </Button>
                </PopoverContent>
              </Popover>
            </>
          )}

          {/* Visibility */}
          <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => toggleVisibility(selectedEl.id)}>
            {selectedEl.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          </Button>

          {/* Delete (only custom elements) */}
          {(selectedEl.type === 'customText' || (selectedEl.type === 'propertyPhoto' && selectedEl.id.startsWith('image-'))) && (
            <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive" onClick={() => deleteElement(selectedEl.id)}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </Card>
      )}

      {/* Interactive Canvas */}
      <Card className="p-3 bg-background">
        <div className="flex items-center justify-between mb-3">
          <div className="text-xs text-muted-foreground">
            Click to select • Double-click text to edit
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={addImageBox}>
              <ImageIcon className="h-3 w-3 mr-1" />
              Add Image
            </Button>
            <Button variant="outline" size="sm" onClick={addCustomText}>
              <Plus className="h-3 w-3 mr-1" />
              Add Text
            </Button>
            <Button variant="outline" size="sm" onClick={resetLayout}>
              <RotateCcw className="h-3 w-3 mr-1" />
              Reset
            </Button>
          </div>
        </div>

        <div
          className="relative border border-border rounded-lg overflow-hidden mx-auto"
          style={{
            width: `${CONTAINER_WIDTH}px`,
            height: `${CONTAINER_HEIGHT}px`,
            backgroundColor: `hsl(${branding.secondaryColor})`,
          }}
          onClick={() => { setSelectedElement(null); setEditingElement(null); }}
        >
          {/* Positioning guidelines - subtle grid */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 1, opacity: 0.15 }}>
            {[25, 50, 75].map(pct => (
              <line key={`v-${pct}`} x1={`${pct}%`} y1="0" x2={`${pct}%`} y2="100%" stroke="currentColor" strokeWidth="0.5" strokeDasharray="4 4" />
            ))}
            {[25, 50, 75].map(pct => (
              <line key={`h-${pct}`} x1="0" y1={`${pct}%`} x2="100%" y2={`${pct}%`} stroke="currentColor" strokeWidth="0.5" strokeDasharray="4 4" />
            ))}
            <rect x="5%" y="5%" width="90%" height="90%" fill="none" stroke="currentColor" strokeWidth="0.5" strokeDasharray="2 6" opacity="0.5" />
          </svg>
          {/* Position indicator for selected element */}
          {selectedEl && (
            <div className="absolute top-1 right-1 bg-black/60 text-white text-[9px] px-1.5 py-0.5 rounded z-[60] font-mono pointer-events-none">
              x:{Math.round(selectedEl.x)}% y:{Math.round(selectedEl.y)}% w:{Math.round(selectedEl.width)}%{selectedEl.height ? ` h:${Math.round(selectedEl.height)}%` : ''}
            </div>
          )}
          {/* Border decoration */}
          {renderBorder()}

          {elements.filter(el => el.visible).map((el) => {
            const isSelected = selectedElement === el.id;
            const elW = (el.width / 100) * CONTAINER_WIDTH;
            const elH = ((el.height || 8) / 100) * CONTAINER_HEIGHT;
            const elX = (el.x / 100) * CONTAINER_WIDTH - elW / 2;
            const elY = (el.y / 100) * CONTAINER_HEIGHT - elH / 2;

            return (
              <Rnd
                key={el.id}
                size={{ width: elW, height: elH }}
                position={{ x: Math.max(0, elX), y: Math.max(0, elY) }}
                bounds="parent"
                onDragStart={(e) => { e.stopPropagation(); setSelectedElement(el.id); }}
                onDragStop={(_e, d) => {
                  const newX = ((d.x + elW / 2) / CONTAINER_WIDTH) * 100;
                  const newY = ((d.y + elH / 2) / CONTAINER_HEIGHT) * 100;
                  updateElement(el.id, {
                    x: Math.max(2, Math.min(98, newX)),
                    y: Math.max(2, Math.min(98, newY))
                  });
                }}
                onResizeStop={(_e, _dir, ref, _delta, pos) => {
                  const newW = (ref.offsetWidth / CONTAINER_WIDTH) * 100;
                  const newH = (ref.offsetHeight / CONTAINER_HEIGHT) * 100;
                  const newX = ((pos.x + ref.offsetWidth / 2) / CONTAINER_WIDTH) * 100;
                  const newY = ((pos.y + ref.offsetHeight / 2) / CONTAINER_HEIGHT) * 100;
                  updateElement(el.id, { width: newW, height: newH, x: newX, y: newY });
                }}
                minWidth={30}
                minHeight={15}
                enableResizing={{
                  top: true, right: true, bottom: true, left: true,
                  topRight: true, bottomRight: true, bottomLeft: true, topLeft: true,
                }}
                className={`${isSelected ? 'ring-2 ring-primary ring-offset-1' : 'hover:ring-1 hover:ring-primary/40'} rounded transition-shadow`}
                style={{ zIndex: isSelected ? 50 : 10, overflow: 'hidden' }}
              >
                <div
                  className="w-full h-full p-1 cursor-grab active:cursor-grabbing select-none overflow-hidden"
                  onClick={(e) => { e.stopPropagation(); setSelectedElement(el.id); }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (EDITABLE_TEXT_TYPES.includes(el.type)) {
                      setEditingElement(el.id);
                    }
                  }}
                >
                  {renderElementContent(el)}
                </div>
              </Rnd>
            );
          })}
        </div>
      </Card>

      {/* Border Style Selector */}
      <Card className="p-4">
        <h4 className="text-sm font-medium mb-3">Border Design</h4>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {BORDER_STYLES.map((bs) => (
            <button
              key={bs.value}
              onClick={() => updateBorderStyle(bs.value)}
              className={`p-2 rounded-lg border-2 text-center transition-all ${
                borderStyle === bs.value
                  ? 'border-primary bg-primary/5'
                  : 'border-border hover:border-primary/50'
              }`}
            >
              <div className="text-xs font-medium">{bs.label}</div>
              <div className="text-[10px] text-muted-foreground mt-0.5">{bs.description}</div>
            </button>
          ))}
        </div>
      </Card>

      {/* Element List */}
      <Card className="p-4">
        <h4 className="text-sm font-medium mb-3">Elements</h4>
        <div className="space-y-1.5">
          {elements.map((el) => (
            <div
              key={el.id}
              className={`flex items-center justify-between py-1.5 px-2 rounded cursor-pointer transition-colors ${
                selectedElement === el.id ? 'bg-primary/10' : 'hover:bg-muted'
              }`}
              onClick={() => setSelectedElement(el.id)}
            >
              <Label className="text-sm cursor-pointer">{ELEMENT_LABELS[el.type]}{el.customText ? `: ${el.customText.substring(0, 20)}...` : ''}</Label>
              <div className="flex items-center gap-1">
                <Switch checked={el.visible} onCheckedChange={() => toggleVisibility(el.id)} />
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
