/**
 * Report CSV Export Utilities
 */

interface ReportExportData {
  report_number: number | null;
  reference: string | null;
  type: string;
  workflow_state: string;
  status: string;
  property_address: string;
  property_city: string;
  scheduled_at: string | null;
  created_at: string;
  finalized_at: string | null;
}

/**
 * Convert reports to CSV and download
 */
export function exportReportsToCSV(reports: ReportExportData[]): void {
  const headers = [
    'Report Number',
    'Reference',
    'Type',
    'Workflow State',
    'Status',
    'Property Address',
    'City',
    'Scheduled Date',
    'Created Date',
    'Finalized Date'
  ];
  
  const csvRows = [];
  csvRows.push(headers.join(','));
  
  for (const report of reports) {
    const row = [
      report.report_number || '',
      report.reference || '',
      report.type,
      report.workflow_state,
      report.status,
      `"${report.property_address}"`,
      report.property_city,
      report.scheduled_at ? new Date(report.scheduled_at).toLocaleDateString() : '',
      new Date(report.created_at).toLocaleDateString(),
      report.finalized_at ? new Date(report.finalized_at).toLocaleDateString() : ''
    ];
    
    csvRows.push(row.join(','));
  }
  
  const csvContent = csvRows.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  
  link.setAttribute('href', url);
  link.setAttribute('download', `reports_export_${new Date().toISOString().split('T')[0]}.csv`);
  link.style.visibility = 'hidden';
  
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  
  URL.revokeObjectURL(url);
}
