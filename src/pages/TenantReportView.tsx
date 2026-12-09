import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { NotificationBell } from '@/components/NotificationBell';
import { LogOut, ArrowLeft, FileText, Calendar, User, Building2, Download, CheckCircle, PenTool } from 'lucide-react';
import { toast } from 'sonner';
import { Logo } from '@/components/Logo';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { SignaturePad } from '@/components/tenant/SignaturePad';
import { PdfPreview } from '@/components/PdfPreview';

interface ReportData {
  id: string;
  type: string;
  status: string;
  report_number: number | null;
  created_at: string;
  finalized_at: string | null;
  scheduled_at: string | null;
  tenancy_start_date: string | null;
  tenancy_end_date: string | null;
  property_id: string;
  property: {
    address_line1: string;
    address_line2: string | null;
    city: string;
    postcode: string | null;
  };
}

interface ReportSection {
  id: string;
  key: string;
  title: string;
  section_order: number;
  json_data: any;
}

interface Signature {
  id: string;
  role: string;
  name: string;
  signed_at: string;
  signature_image_url: string | null;
}

const TenantReportView = () => {
  const { reportId } = useParams();
  const navigate = useNavigate();
  const [report, setReport] = useState<ReportData | null>(null);
  const [sections, setSections] = useState<ReportSection[]>([]);
  const [signatures, setSignatures] = useState<Signature[]>([]);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>('');
  const [assignedRow, setAssignedRow] = useState<{ id: string; signed_at: string | null } | null>(null);
  const [allAssigned, setAllAssigned] = useState<Array<{ email: string; name: string | null; signed_at: string | null }>>([]);
  const [pdfUrl, setPdfUrl] = useState<string>('');
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);

  const hasTenantSignature = !!assignedRow?.signed_at || signatures.some(s => s.role === 'tenant' && s.name && userEmail);
  const canSign = !!assignedRow && !assignedRow.signed_at;

  useEffect(() => {
    const loadReport = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        
        if (!user) {
          navigate('/auth');
          return;
        }

        setUserId(user.id);

        // Look up tenant profile email for assignment matching
        const { data: prof } = await supabase
          .from('profiles')
          .select('email')
          .eq('id', user.id)
          .single();
        setUserEmail(prof?.email || '');

        // Check if user has tenant role
        const { data: roleData } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', user.id)
          .single();

        if (roleData?.role !== 'tenant') {
          navigate('/dashboard');
          return;
        }

        // Load this user's assignment + everyone assigned
        const { data: allAssignments } = await supabase
          .from('report_tenants')
          .select('id, email, name, signed_at, tenant_user_id')
          .eq('report_id', reportId);
        const mine = (allAssignments || []).find(
          (r: any) =>
            r.tenant_user_id === user.id ||
            (prof?.email && r.email.toLowerCase() === prof.email.toLowerCase())
        );
        setAssignedRow(mine ? { id: mine.id, signed_at: mine.signed_at } : null);
        setAllAssigned((allAssignments || []).map((r: any) => ({
          email: r.email, name: r.name, signed_at: r.signed_at,
        })));

        // Load report data
        const { data: reportData, error: reportError } = await supabase
          .from('reports')
          .select(`
            id,
            type,
            status,
            report_number,
            created_at,
            finalized_at,
            scheduled_at,
            tenancy_start_date,
            tenancy_end_date,
            property_id,
            property:properties(
              address_line1,
              address_line2,
              city,
              postcode
            )
          `)
          .eq('id', reportId)
          .single();

        if (reportError) {
          console.error('Error loading report:', reportError);
          toast.error('Failed to load report');
          navigate('/tenant');
          return;
        }

        // Allow viewing reports that are awaiting signature or finalized
        if (!reportData || (reportData.status !== 'finalized' && reportData.status !== 'awaiting_signature')) {
          toast.error('Report not available');
          navigate('/tenant');
          return;
        }

        // Transform the data
        const transformedReport = {
          ...reportData,
          property: Array.isArray(reportData.property) 
            ? reportData.property[0] 
            : reportData.property
        };
        
        setReport(transformedReport as ReportData);

        // Load sections
        const { data: sectionsData } = await supabase
          .from('report_sections')
          .select('id, key, title, section_order, json_data')
          .eq('report_id', reportId)
          .order('section_order', { ascending: true });

        if (sectionsData) {
          setSections(sectionsData);
        }

        // Load signatures
        await loadSignatures();
      } catch (error: any) {
        console.error('Error:', error);
        toast.error('Failed to load report');
      } finally {
        setLoading(false);
      }
    };

    if (reportId) {
      loadReport();
    }
  }, [reportId, navigate]);

  useEffect(() => {
    if (!reportId || !report) return;
    let revoked = false;
    let currentUrl = '';
    const loadPdf = async () => {
      setPdfLoading(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        const response = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-pdf`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({ reportId, locale: 'en' }),
          }
        );
        if (!response.ok) {
          const err = await response.json().catch(() => ({}));
          throw new Error(err.error || 'Failed to load PDF');
        }
        const blob = await response.blob();
        if (revoked) return;
        currentUrl = URL.createObjectURL(blob);
        setPdfUrl(currentUrl);
        setPdfBlob(blob);
      } catch (e: any) {
        console.error('PDF load error:', e);
        toast.error(e.message || 'Failed to load PDF');
      } finally {
        setPdfLoading(false);
      }
    };
    loadPdf();
    return () => {
      revoked = true;
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [reportId, report?.status, report?.finalized_at]);

  const loadSignatures = async () => {
    const { data: signaturesData } = await supabase
      .from('signatures')
      .select('id, role, name, signed_at, signature_image_url')
      .eq('report_id', reportId)
      .order('signed_at', { ascending: true });

    if (signaturesData) {
      setSignatures(signaturesData);
    }
  };

  const handleSignReport = async (signatureDataUrl: string, name: string) => {
    if (!reportId || !userId) return;

    try {
      // Convert base64 to blob
      const response = await fetch(signatureDataUrl);
      const blob = await response.blob();
      
      // Upload signature image to tenant-documents (private bucket the tenant has access to).
      // The PDF generator downloads it via service role for embedding.
      const fileName = `${userId}/${reportId}_tenant_${Date.now()}.png`;
      const { error: uploadError } = await supabase.storage
        .from('tenant-documents')
        .upload(fileName, blob, {
          contentType: 'image/png'
        });

      if (uploadError) {
        console.error('Upload error:', uploadError);
        throw new Error('Failed to upload signature');
      }

      // Build the standard public-style URL; the edge function falls back to a service-role
      // download for private buckets.
      const { data: urlData } = supabase.storage
        .from('tenant-documents')
        .getPublicUrl(fileName);

      // Insert signature record
      const { error: insertError } = await supabase
        .from('signatures')
        .insert({
          report_id: reportId,
          role: 'tenant',
          name: name,
          signature_image_url: urlData.publicUrl,
          signed_at: new Date().toISOString(),
        });

      if (insertError) {
        console.error('Insert error:', insertError);
        throw new Error('Failed to save signature');
      }

      // Refresh state — DB trigger finalizes the report when all assigned tenants have signed
      const { data: updatedReport } = await supabase
        .from('reports')
        .select('status, finalized_at')
        .eq('id', reportId)
        .single();

      const { data: refreshedAssignments } = await supabase
        .from('report_tenants')
        .select('id, email, name, signed_at, tenant_user_id')
        .eq('report_id', reportId);
      const mine = (refreshedAssignments || []).find(
        (r: any) => r.tenant_user_id === userId || (userEmail && r.email.toLowerCase() === userEmail.toLowerCase())
      );
      setAssignedRow(mine ? { id: mine.id, signed_at: mine.signed_at } : null);
      setAllAssigned((refreshedAssignments || []).map((r: any) => ({
        email: r.email, name: r.name, signed_at: r.signed_at,
      })));

      const allSigned = (refreshedAssignments || []).every((r: any) => r.signed_at);
      toast.success(allSigned ? 'Report signed and finalized!' : 'Signature saved. Waiting for other tenants to sign.');

      await loadSignatures();
      if (updatedReport) {
        setReport(prev => prev ? { ...prev, status: updatedReport.status, finalized_at: updatedReport.finalized_at } : prev);
      }
    } catch (error: any) {
      console.error('Error signing report:', error);
      toast.error(error.message || 'Failed to sign report');
      throw error;
    }
  };

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error('Error signing out');
    } else {
      navigate('/');
    }
  };

  const handleDownloadPDF = () => {
    if (!pdfUrl) {
      toast.info('PDF is still loading');
      return;
    }
    const a = document.createElement('a');
    a.href = pdfUrl;
    const reportDate = new Date().toISOString().split('T')[0];
    a.download = `${report?.type || 'report'}-${report?.report_number || reportId}-${reportDate}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
          <h2 className="text-xl font-semibold mb-2">Report Not Found</h2>
          <Button onClick={() => navigate('/tenant')}>Back to Portal</Button>
        </div>
      </div>
    );
  }

  const tenantDeclaration = report.type === 'check_in' 
    ? 'I confirm that I have inspected the property and this inventory accurately reflects its condition and contents at the start of my tenancy. I understand that I am responsible for reporting any discrepancies within 7 days.'
    : 'I confirm that I have reviewed this check-out report and agree that it accurately reflects the condition of the property at the end of my tenancy.';

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-secondary/10">
      {/* Header */}
      <header className="border-b bg-background/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-3 sm:px-4 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <Button variant="ghost" size="sm" onClick={() => navigate('/tenant')} className="px-2 sm:px-3">
              <ArrowLeft className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Back</span>
            </Button>
            <div className="hidden sm:flex items-center cursor-pointer" onClick={() => navigate('/tenant')}>
              <Logo className="h-7 sm:h-8" />
            </div>
          </div>
          <div className="flex items-center gap-1 sm:gap-4">
            <NotificationBell />
            <Button variant="ghost" size="sm" onClick={handleSignOut} className="px-2 sm:px-3">
              <LogOut className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-3 sm:px-4 py-4 sm:py-8">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Report Header */}
          <Card>
            <CardHeader>
              <div className="flex items-start justify-between">
                <div>
                  <CardTitle className="text-2xl capitalize flex items-center gap-2">
                    <FileText className="h-6 w-6 text-primary" />
                    {report.type.replace('_', ' ')} Report
                    {report.report_number && ` #${report.report_number}`}
                  </CardTitle>
                  <CardDescription className="mt-2 flex items-center gap-2">
                    <Building2 className="h-4 w-4" />
                    {report.property.address_line1}
                    {report.property.address_line2 && `, ${report.property.address_line2}`}
                    {`, ${report.property.city}`}
                    {report.property.postcode && ` ${report.property.postcode}`}
                  </CardDescription>
                </div>
                <div className="flex flex-col gap-2 items-end">
                  {report.status === 'finalized' ? (
                    <Badge variant="default" className="bg-green-600">
                      <CheckCircle className="h-3 w-3 mr-1" />
                      Finalized
                    </Badge>
                  ) : (
                    <Badge variant="default" className="bg-amber-600">
                      <PenTool className="h-3 w-3 mr-1" />
                      Awaiting Your Signature
                    </Badge>
                  )}
                  {hasTenantSignature && (
                    <Badge variant="outline" className="text-green-600 border-green-600">
                      <PenTool className="h-3 w-3 mr-1" />
                      Signed
                    </Badge>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                {report.finalized_at && (
                  <div>
                    <p className="text-muted-foreground">Finalized</p>
                    <p className="font-medium flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {format(new Date(report.finalized_at), 'PPP')}
                    </p>
                  </div>
                )}
                {report.tenancy_start_date && (
                  <div>
                    <p className="text-muted-foreground">Tenancy Start</p>
                    <p className="font-medium">
                      {format(new Date(report.tenancy_start_date), 'PP')}
                    </p>
                  </div>
                )}
                {report.tenancy_end_date && (
                  <div>
                    <p className="text-muted-foreground">Tenancy End</p>
                    <p className="font-medium">
                      {format(new Date(report.tenancy_end_date), 'PP')}
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-4">
                <Button onClick={handleDownloadPDF}>
                  <Download className="h-4 w-4 mr-2" />
                  Download PDF
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* PDF Preview */}
          <Card>
            <CardHeader>
              <CardTitle>Report PDF</CardTitle>
              <CardDescription>
                {pdfLoading ? 'Generating PDF preview…' : 'Preview of your inspection report'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {pdfLoading && !pdfUrl ? (
                <div className="flex items-center justify-center h-[600px] bg-secondary/30 rounded-md">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                </div>
              ) : pdfBlob ? (
                <div className="max-h-[80vh] overflow-auto bg-secondary/20 rounded-md p-4">
                  <PdfPreview data={pdfBlob} />
                </div>
              ) : (
                <div className="flex items-center justify-center h-[300px] bg-secondary/30 rounded-md text-sm text-muted-foreground">
                  PDF unavailable
                </div>
              )}
            </CardContent>
          </Card>

          {/* Assignment progress */}
          {allAssigned.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Tenant Signatures ({allAssigned.filter(a => a.signed_at).length}/{allAssigned.length})</CardTitle>
                {!canSign && !assignedRow && (
                  <CardDescription>You are not assigned as a signer for this report.</CardDescription>
                )}
              </CardHeader>
              <CardContent className="space-y-2">
                {allAssigned.map((a) => (
                  <div key={a.email} className="flex items-center justify-between text-sm">
                    <div className="truncate">{a.name || a.email}</div>
                    {a.signed_at ? (
                      <Badge variant="outline" className="text-green-600 border-green-600 text-xs">Signed</Badge>
                    ) : (
                      <Badge variant="outline" className="text-amber-600 border-amber-600 text-xs">Pending</Badge>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Signature Pad - only shown to tenants assigned to this report who haven't signed */}
          {canSign && (
            <SignaturePad
              onSign={handleSignReport}
              signerRole="tenant"
              declaration={tenantDeclaration}
            />
          )}

          {/* Existing Signatures */}
          {signatures.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Signatures</CardTitle>
                <CardDescription>
                  This report has been signed by the following parties
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {signatures.map((sig) => (
                    <div key={sig.id} className="border rounded-lg p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <User className="h-4 w-4 text-primary" />
                        <span className="font-medium">{sig.name}</span>
                        <Badge variant="outline" className="capitalize text-xs">
                          {sig.role}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Signed on {format(new Date(sig.signed_at), 'PPP p')}
                      </p>
                      {sig.signature_image_url && (
                        <div className="mt-2 p-2 bg-white rounded border">
                          <img 
                            src={sig.signature_image_url} 
                            alt={`${sig.name}'s signature`}
                            className="max-h-16 w-auto"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
};

export default TenantReportView;
