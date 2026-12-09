import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { 
  X, 
  MapPin, 
  Clock, 
  Car, 
  User,
  CheckCircle2,
  Circle,
  Navigation
} from 'lucide-react';
import { format } from 'date-fns';

interface RouteStop {
  id: string;
  property_id: string;
  property_address: string;
  property_city: string;
  start_time: string;
  end_time: string;
  sequence_index: number;
  drive_minutes_from_previous: number;
  service_minutes: number;
  status: string;
}

interface RouteDay {
  id: string;
  clerk_id: string;
  clerk_name: string;
  route_date: string;
  total_drive_minutes: number;
  total_service_minutes: number;
  total_stops: number;
  status: string;
  stops: RouteStop[];
}

interface RouteDetailsPanelProps {
  routeDay: RouteDay | null;
  onClose: () => void;
  onApply?: (routeDayId: string) => void;
  onDiscard?: (routeDayId: string) => void;
}

export const RouteDetailsPanel = ({ 
  routeDay, 
  onClose,
  onApply,
  onDiscard 
}: RouteDetailsPanelProps) => {
  if (!routeDay) return null;

  const formatTime = (dateString: string) => {
    return format(new Date(dateString), 'HH:mm');
  };

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return `${hours}h ${mins}m`;
    }
    return `${mins}m`;
  };

  const isDraft = routeDay.status === 'draft';

  return (
    <Card className="w-80 h-full flex flex-col border-l rounded-none">
      <CardHeader className="pb-3 flex-shrink-0">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg flex items-center gap-2">
            <Navigation className="h-5 w-5" />
            Route Details
          </CardTitle>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <User className="h-4 w-4" />
          <span>{routeDay.clerk_name}</span>
          <Badge variant={isDraft ? 'secondary' : 'default'} className="ml-auto">
            {isDraft ? 'Draft' : 'Confirmed'}
          </Badge>
        </div>
        <div className="text-sm font-medium">
          {format(new Date(routeDay.route_date), 'EEEE, MMMM d, yyyy')}
        </div>
      </CardHeader>

      <div className="px-4 pb-3 flex-shrink-0">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="bg-muted rounded-lg p-2">
            <div className="text-lg font-bold">{routeDay.total_stops}</div>
            <div className="text-xs text-muted-foreground">Stops</div>
          </div>
          <div className="bg-muted rounded-lg p-2">
            <div className="text-lg font-bold">{formatDuration(routeDay.total_drive_minutes)}</div>
            <div className="text-xs text-muted-foreground">Driving</div>
          </div>
          <div className="bg-muted rounded-lg p-2">
            <div className="text-lg font-bold">{formatDuration(routeDay.total_service_minutes)}</div>
            <div className="text-xs text-muted-foreground">Service</div>
          </div>
        </div>
      </div>

      <Separator />

      <ScrollArea className="flex-1 px-4 py-3">
        <div className="space-y-1">
          {routeDay.stops.sort((a, b) => a.sequence_index - b.sequence_index).map((stop, index) => (
            <div key={stop.id}>
              {/* Drive time indicator */}
              {stop.drive_minutes_from_previous > 0 && (
                <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
                  <div className="w-6 flex justify-center">
                    <div className="w-px h-6 bg-border" />
                  </div>
                  <Car className="h-3 w-3" />
                  <span>{formatDuration(stop.drive_minutes_from_previous)} drive</span>
                </div>
              )}
              
              {/* Stop card */}
              <div className={`flex gap-3 p-3 rounded-lg border ${
                stop.status === 'completed' 
                  ? 'bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-900' 
                  : stop.status === 'draft'
                  ? 'bg-muted/50 border-dashed'
                  : 'bg-background'
              }`}>
                <div className="flex flex-col items-center">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                    stop.status === 'completed'
                      ? 'bg-green-500 text-white'
                      : stop.status === 'draft'
                      ? 'bg-muted-foreground/30 text-muted-foreground'
                      : 'bg-primary text-primary-foreground'
                  }`}>
                    {stop.status === 'completed' ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      index + 1
                    )}
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm truncate">
                    {stop.property_address}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {stop.property_city}
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatTime(stop.start_time)} - {formatTime(stop.end_time)}
                    </span>
                    <span>{formatDuration(stop.service_minutes)}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>

      {isDraft && (onApply || onDiscard) && (
        <>
          <Separator />
          <div className="p-4 flex gap-2">
            {onDiscard && (
              <Button 
                variant="outline" 
                size="sm" 
                className="flex-1"
                onClick={() => onDiscard(routeDay.id)}
              >
                Discard
              </Button>
            )}
            {onApply && (
              <Button 
                size="sm" 
                className="flex-1"
                onClick={() => onApply(routeDay.id)}
              >
                Apply Route
              </Button>
            )}
          </div>
        </>
      )}
    </Card>
  );
};
