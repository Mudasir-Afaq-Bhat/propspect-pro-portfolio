import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Bell } from 'lucide-react';
import { toast } from 'sonner';

export function NotificationsSettings() {
  const [desktopEnabled, setDesktopEnabled] = useState(false);
  const [browserSupport, setBrowserSupport] = useState(true);

  useEffect(() => {
    // Check if browser supports notifications
    if (!('Notification' in window)) {
      setBrowserSupport(false);
      return;
    }

    // Check current permission
    setDesktopEnabled(Notification.permission === 'granted');
  }, []);

  const handleToggle = async (checked: boolean) => {
    if (!browserSupport) {
      toast.error('Your browser does not support desktop notifications');
      return;
    }

    if (checked) {
      try {
        const permission = await Notification.requestPermission();
        if (permission === 'granted') {
          setDesktopEnabled(true);
          toast.success('Desktop notifications enabled');
          
          // Show a test notification
          new Notification('Propspect Pro', {
            body: 'You will now receive desktop notifications',
            icon: '/favicon.ico',
          });
        } else {
          toast.error('Notification permission denied');
        }
      } catch (error) {
        console.error('Error requesting notification permission:', error);
        toast.error('Failed to enable notifications');
      }
    } else {
      setDesktopEnabled(false);
      toast.info('Desktop notifications disabled. You can re-enable them in your browser settings.');
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-primary" />
          <CardTitle>Notifications</CardTitle>
        </div>
        <CardDescription>
          Manage how you receive notifications
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <Label htmlFor="desktop-notifications">Desktop Notifications</Label>
            <p className="text-sm text-muted-foreground">
              Receive browser notifications for important updates
            </p>
          </div>
          <Switch
            id="desktop-notifications"
            checked={desktopEnabled}
            onCheckedChange={handleToggle}
            disabled={!browserSupport}
          />
        </div>

        {!browserSupport && (
          <p className="text-sm text-destructive">
            Your browser does not support desktop notifications
          </p>
        )}

        {browserSupport && Notification.permission === 'denied' && (
          <p className="text-sm text-warning">
            Notifications are blocked. Please enable them in your browser settings.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
