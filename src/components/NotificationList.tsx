import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CheckCircle2, XCircle, Clock, MapPin, Bell, X } from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';

interface NotificationListProps {
  notifications: any[];
  onUpdate: () => void;
  onClose: () => void;
}

export const NotificationList = ({ notifications, onUpdate, onClose }: NotificationListProps) => {
  const navigate = useNavigate();

  const handleAcceptInvitation = async (notification: any) => {
    try {
      // Use invitation_id from metadata if available, otherwise fall back to notification.id
      const invitationId = notification.metadata?.invitation_id || notification.id;
      
      const { data, error } = await supabase.rpc('accept_org_invitation', {
        _invitation_id: invitationId,
        _org_id: notification.metadata.org_id,
        _role: notification.metadata.role,
      });

      if (error) throw error;
      
      const result = data as { success: boolean; error?: string };
      if (!result.success) throw new Error(result.error);

      toast.success('You have joined the organization!');
      onUpdate();
      onClose();
      
      // Reload to update org context
      window.location.href = '/dashboard';
    } catch (error: any) {
      toast.error(error.message || 'Failed to accept invitation');
    }
  };

  const handleDeclineInvitation = async (notification: any) => {
    try {
      // Use invitation_id from metadata if available, otherwise fall back to notification.id
      const invitationId = notification.metadata?.invitation_id || notification.id;
      
      const { data, error } = await supabase.rpc('decline_org_invitation', {
        _invitation_id: invitationId,
      });

      if (error) throw error;
      
      const result = data as { success: boolean; error?: string };
      if (!result.success) throw new Error(result.error);

      toast.success('Invitation declined');
      onUpdate();
    } catch (error: any) {
      toast.error(error.message || 'Failed to decline invitation');
    }
  };

  const handleMarkAsRead = async (notificationId: string, actionUrl?: string) => {
    try {
      await supabase
        .from('notifications')
        .update({ read: true })
        .eq('id', notificationId);

      onUpdate();

      if (actionUrl) {
        onClose();
        navigate(actionUrl);
      }
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  const handleDeleteNotification = async (notificationId: string) => {
    try {
      await supabase
        .from('notifications')
        .delete()
        .eq('id', notificationId);

      toast.success('Notification deleted');
      onUpdate();
    } catch (error) {
      console.error('Error deleting notification:', error);
      toast.error('Failed to delete notification');
    }
  };

  if (notifications.length === 0) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        <Bell className="h-12 w-12 mx-auto mb-2 opacity-20" />
        <p>No notifications</p>
      </div>
    );
  }

  return (
    <div className="space-y-2 p-2">
      <div className="px-2 py-1 font-semibold text-sm">Notifications</div>
      {notifications.map((notification) => (
        <Card
          key={notification.id}
          className={`p-3 transition-colors ${
            !notification.read ? 'bg-accent/50' : 'bg-background'
          }`}
        >
          <div className="flex gap-3">
            <div className="flex-shrink-0 mt-1">
              {notification.type === 'inspection_assigned' ? (
                <MapPin className="h-5 w-5 text-primary" />
              ) : (
                <Clock className="h-5 w-5 text-primary" />
              )}
            </div>
            <div className="flex-1 space-y-2">
              <div>
                <h4 className="font-semibold text-sm">{notification.title}</h4>
                <p className="text-sm text-muted-foreground mt-1">{notification.message}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true })}
                </p>
              </div>

              {notification.type === 'org_invitation' && !notification.read && (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => handleAcceptInvitation(notification)}
                    className="flex-1"
                  >
                    <CheckCircle2 className="h-4 w-4 mr-1" />
                    Accept
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleDeclineInvitation(notification)}
                    className="flex-1"
                  >
                    <XCircle className="h-4 w-4 mr-1" />
                    Decline
                  </Button>
                </div>
              )}

              {(notification.type === 'inspection_assigned' || notification.type === 'ai_processing_complete') && notification.action_url && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleMarkAsRead(notification.id, notification.action_url)}
                  className="w-full"
                >
                  View Report
                </Button>
              )}

              {notification.read && notification.type !== 'inspection_assigned' && notification.type !== 'ai_processing_complete' && (
                <p className="text-xs text-muted-foreground italic">Completed</p>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 flex-shrink-0"
              onClick={(e) => {
                e.stopPropagation();
                handleDeleteNotification(notification.id);
              }}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      ))}
    </div>
  );
};
