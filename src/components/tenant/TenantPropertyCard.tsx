import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Building2, Bed, Bath, Calendar, FileText, MapPin } from 'lucide-react';
import { format } from 'date-fns';

interface TenantPropertyCardProps {
  property: {
    id: string;
    address_line1: string;
    address_line2: string | null;
    city: string;
    postcode: string | null;
    property_type: string | null;
    bedrooms: number | null;
    bathrooms: number | null;
  };
  unit?: {
    id: string;
    unit_number: string;
    unit_name: string | null;
  } | null;
  tenancyStart: string | null;
  tenancyEnd: string | null;
  reportCount: number;
  onViewReports: () => void;
}

export const TenantPropertyCard = ({
  property,
  unit,
  tenancyStart,
  tenancyEnd,
  reportCount,
  onViewReports,
}: TenantPropertyCardProps) => {
  return (
    <Card className="hover:shadow-lg transition-shadow">
      <CardHeader>
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              {property.address_line1}
            </CardTitle>
            <CardDescription className="flex items-center gap-1 mt-1">
              <MapPin className="h-3 w-3" />
              {property.city}{property.postcode && `, ${property.postcode}`}
            </CardDescription>
          </div>
          {property.property_type && (
            <span className="text-xs px-2 py-1 bg-secondary rounded capitalize">
              {property.property_type}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {unit && (
          <div className="text-sm text-muted-foreground">
            <span className="font-medium">Unit:</span> {unit.unit_number}
            {unit.unit_name && ` - ${unit.unit_name}`}
          </div>
        )}

        <div className="flex gap-4 text-sm text-muted-foreground">
          {property.bedrooms !== null && (
            <span className="flex items-center gap-1">
              <Bed className="h-4 w-4" />
              {property.bedrooms} bed
            </span>
          )}
          {property.bathrooms !== null && (
            <span className="flex items-center gap-1">
              <Bath className="h-4 w-4" />
              {property.bathrooms} bath
            </span>
          )}
        </div>

        {(tenancyStart || tenancyEnd) && (
          <div className="text-sm space-y-1">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Calendar className="h-4 w-4" />
              <span>Tenancy Period:</span>
            </div>
            <div className="pl-6 text-foreground">
              {tenancyStart && format(new Date(tenancyStart), 'PP')}
              {tenancyStart && tenancyEnd && ' - '}
              {tenancyEnd && format(new Date(tenancyEnd), 'PP')}
              {tenancyStart && !tenancyEnd && ' - Present'}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <span className="text-sm text-muted-foreground flex items-center gap-1">
            <FileText className="h-4 w-4" />
            {reportCount} report{reportCount !== 1 ? 's' : ''}
          </span>
          <Button size="sm" variant="outline" onClick={onViewReports}>
            View Reports
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
