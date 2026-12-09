/**
 * CSV Export Utilities
 * Functions to export properties and reports to CSV format
 */

interface PropertyExportData {
  address_line1: string;
  address_line2: string | null;
  city: string;
  postcode: string | null;
  property_type: string | null;
  furnishing_status: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  remote_id: string | null;
  uprn: string | null;
  tags: string[] | null;
  created_at: string;
}

interface ReportExportData {
  report_number: number | null;
  reference: string | null;
  type: string;
  workflow_state: string;
  status: string;
  property_address: string;
  scheduled_at: string | null;
  created_at: string;
  finalized_at: string | null;
}

/**
 * Convert data to CSV format
 */
function convertToCSV(data: any[], headers: string[]): string {
  const csvRows = [];
  
  // Add header row
  csvRows.push(headers.join(','));
  
  // Add data rows
  for (const row of data) {
    const values = headers.map(header => {
      const value = row[header];
      
      // Handle different data types
      if (value === null || value === undefined) {
        return '';
      }
      
      // Handle arrays (like tags)
      if (Array.isArray(value)) {
        return `"${value.join(', ')}"`;
      }
      
      // Handle strings with commas or quotes
      const stringValue = String(value);
      if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
        return `"${stringValue.replace(/"/g, '""')}"`;
      }
      
      return stringValue;
    });
    
    csvRows.push(values.join(','));
  }
  
  return csvRows.join('\n');
}

/**
 * Download CSV file
 */
function downloadCSV(csvContent: string, filename: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.visibility = 'hidden';
  
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  
  URL.revokeObjectURL(url);
}

/**
 * Export properties to CSV
 */
export function exportPropertiesToCSV(properties: PropertyExportData[]): void {
  const headers = [
    'address_line1',
    'address_line2',
    'city',
    'postcode',
    'property_type',
    'furnishing_status',
    'bedrooms',
    'bathrooms',
    'remote_id',
    'uprn',
    'tags',
    'created_at'
  ];
  
  const csvContent = convertToCSV(properties, headers);
  const timestamp = new Date().toISOString().split('T')[0];
  downloadCSV(csvContent, `properties_export_${timestamp}.csv`);
}

/**
 * Export reports to CSV
 */
export function exportReportsToCSV(reports: ReportExportData[]): void {
  const headers = [
    'report_number',
    'reference',
    'type',
    'workflow_state',
    'status',
    'property_address',
    'scheduled_at',
    'created_at',
    'finalized_at'
  ];
  
  const csvContent = convertToCSV(reports, headers);
  const timestamp = new Date().toISOString().split('T')[0];
  downloadCSV(csvContent, `reports_export_${timestamp}.csv`);
}
