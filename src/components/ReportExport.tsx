import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Download, FileText, Eye } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PdfPreview } from '@/components/PdfPreview';

interface ReportExportProps {
  reportId: string;
  reportName: string;
  templateId?: string | null;
}

export const ReportExport = ({ reportId, reportName, templateId }: ReportExportProps) => {
  const [exporting, setExporting] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [loadingTemplate, setLoadingTemplate] = useState(true);
  const { i18n } = useTranslation();

  // Check template is loaded
  useEffect(() => {
    const checkTemplate = async () => {
      if (templateId) {
        setLoadingTemplate(true);
        const { data, error } = await supabase
          .from('templates')
          .select('json_schema')
          .eq('id', templateId)
          .single();
        
        if (!error && data) {
          console.log('Template preferences loaded');
        }
      }
      setLoadingTemplate(false);
    };
    
    checkTemplate();
  }, [templateId]);

  const handlePreview = async () => {
    setExporting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('No session found');

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-pdf`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ reportId, locale: i18n.language }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Preview failed');
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);
      setPreviewBlob(blob);
      setPreviewOpen(true);
    } catch (error: any) {
      console.error('Preview error:', error);
      toast.error(error.message || 'Failed to preview PDF');
    } finally {
      setExporting(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('No session found');

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-pdf`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ reportId, locale: i18n.language }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Export failed');
      }

      // Download the file
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const reportDate = new Date().toISOString().split('T')[0];
      a.download = `${reportName}-${reportDate}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast.success('Report exported as PDF');
    } catch (error: any) {
      console.error('Export error:', error);
      toast.error(error.message || 'Failed to export PDF');
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <div className="flex gap-2">
        <Button 
          variant="outline" 
          onClick={handlePreview} 
          disabled={exporting || loadingTemplate}
          className="gap-2"
        >
          <Eye className="h-4 w-4" />
          Preview
        </Button>
        
        <Button 
          onClick={handleExport} 
          disabled={exporting || loadingTemplate} 
          className="gap-2"
        >
          <Download className="h-4 w-4" />
          {exporting ? 'Generating...' : loadingTemplate ? 'Loading...' : 'Export PDF'}
        </Button>
      </div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-4xl h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>PDF Preview - {reportName}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground mb-4">
            Preview of your inspection report based on template settings.
          </p>
          <div className="flex-1 min-h-0 overflow-auto bg-secondary/20 rounded p-4">
            {previewBlob && <PdfPreview data={previewBlob} />}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
