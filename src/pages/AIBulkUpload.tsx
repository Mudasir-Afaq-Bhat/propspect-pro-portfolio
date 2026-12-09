import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from 'react-i18next';
import { Upload, CheckCircle2, Loader2, Check, ChevronsUpDown, ImageIcon, Mic, FolderOpen, Smartphone, LogOut } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { supabase } from "@/integrations/supabase/client";
import { z } from "zod";
import { FileManager } from "@/components/FileManager";
import { RoomBuilder } from "@/components/RoomBuilder";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { compressImage } from "@/utils/imageCompression";
import { toJpegFile, audioInfo } from "@/utils/mediaUpload";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/AppSidebar';
import { NotificationBell } from '@/components/NotificationBell';
import { Logo } from '@/components/Logo';

interface UploadedFile {
  file: File;
  room: string;
  type: 'image' | 'audio';
}

interface ProcessingResult {
  room: string;
  items: Array<{
    name: string;
    condition: string;
    notes: string;
  }>;
}

const webhookSchema = z.object({
  url: z.string()
    .url({ message: "Invalid URL format" })
    .startsWith('https://', { message: "Webhook must use HTTPS" })
    .max(500, { message: "URL too long" })
    .refine(
      (url) => {
        try {
          const domain = new URL(url).hostname;
          // Allow n8n domains and localhost for development
          return domain.endsWith('.n8n.cloud') || 
                 domain.endsWith('.n8n.io') ||
                 domain === 'localhost' || 
                 domain === '127.0.0.1' ||
                 domain.startsWith('n8n.');
        } catch {
          return false;
        }
      },
      { message: "Only n8n domains are allowed for security" }
    )
});

// Verify webhook signature using HMAC-SHA256
const verifyWebhookSignature = async (
  payload: string,
  signature: string,
  secret: string
): Promise<boolean> => {
  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
    const expectedSignature = Array.from(new Uint8Array(sig))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    return signature === expectedSignature;
  } catch (error) {
    console.error('Signature verification error:', error);
    return false;
  }
};

const AIBulkUpload = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const isMobile = useIsMobile();
  const [uploadMode, setUploadMode] = useState<'folder' | 'room-builder'>('folder');
  const [uploadType, setUploadType] = useState<'both' | 'images' | 'audio'>('both');
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [reports, setReports] = useState<any[]>([]);
  const [selectedReport, setSelectedReport] = useState<string>('');
  const [loadingReports, setLoadingReports] = useState(true);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [openReportCombobox, setOpenReportCombobox] = useState(false);

  // Auto-switch to room builder on mobile
  useEffect(() => {
    if (isMobile) {
      setUploadMode('room-builder');
    }
  }, [isMobile]);

  useEffect(() => {
    loadReports();
    const reportId = searchParams.get('reportId');
    if (reportId) {
      setSelectedReport(reportId);
    }
  }, [searchParams]);

  useEffect(() => {
    const loadOrgAndWebhook = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from('profiles')
        .select('org_id')
        .eq('id', user.id)
        .single();

      if (profile) {
        setOrgId(profile.org_id);
        
        const { data: org } = await supabase
          .from('org_safe_view')
          .select('n8n_webhook_url')
          .eq('id', profile.org_id)
          .single();

        if (org?.n8n_webhook_url) {
          setWebhookUrl(org.n8n_webhook_url);
        }
      }
    };

    loadOrgAndWebhook();
  }, []);

  const loadReports = async () => {
    try {
      const { data } = await supabase
        .from('reports')
        .select('id, type, status, property_id, report_number, properties(address_line1, city)')
        .eq('status', 'draft')
        .order('created_at', { ascending: false })
        .limit(20);

      setReports(data || []);
    } catch (error) {
      console.error('Error loading reports:', error);
    } finally {
      setLoadingReports(false);
    }
  };

  const handleFilesDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    
    const items = Array.from(e.dataTransfer.items);
    const allFiles: File[] = [];
    
    // Process each dropped item (could be files or folders)
    for (const item of items) {
      if (item.kind === 'file') {
        // Check if it's a directory using webkitGetAsEntry
        const entry = item.webkitGetAsEntry?.();
        
        if (entry) {
          if (entry.isDirectory) {
            // Handle directory
            const files = await readDirectory(entry as FileSystemDirectoryEntry);
            allFiles.push(...files);
          } else if (entry.isFile) {
            // Handle file
            const file = item.getAsFile();
            if (file) allFiles.push(file);
          }
        } else {
          // Fallback for browsers without webkitGetAsEntry
          const file = item.getAsFile();
          if (file) allFiles.push(file);
        }
      }
    }
    
    await processFiles(allFiles);
  };

  // Recursive function to read directory contents
  const readDirectory = async (directory: FileSystemDirectoryEntry): Promise<File[]> => {
    const files: File[] = [];
    const reader = directory.createReader();
    
    return new Promise((resolve, reject) => {
      const readEntries = () => {
        reader.readEntries(async (entries) => {
          if (entries.length === 0) {
            resolve(files);
            return;
          }
          
          for (const entry of entries) {
            if (entry.isFile) {
              const file = await new Promise<File>((resolveFile, rejectFile) => {
                (entry as FileSystemFileEntry).file(
                  (file) => {
                    // Add the directory structure to the file
                    Object.defineProperty(file, 'webkitRelativePath', {
                      value: entry.fullPath.substring(1), // Remove leading slash
                      writable: false
                    });
                    resolveFile(file);
                  },
                  rejectFile
                );
              });
              files.push(file);
            } else if (entry.isDirectory) {
              const subFiles = await readDirectory(entry as FileSystemDirectoryEntry);
              files.push(...subFiles);
            }
          }
          
          // Continue reading if there are more entries
          readEntries();
        }, reject);
      };
      
      readEntries();
    });
  };

  const handleFilesSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const selectedFiles = Array.from(e.target.files);
      await processFiles(selectedFiles);
    }
  };

  const processFiles = async (fileList: File[]) => {
    const newFiles: UploadedFile[] = [];
    
    for (const file of fileList) {
      const isImage = file.type.startsWith('image/');
      const isAudio = file.type.startsWith('audio/');
      
      // Extract room name from folder structure: Property/RoomName/file.jpg
      let room = 'General';
      
      if (file.webkitRelativePath) {
        const pathParts = file.webkitRelativePath.split('/');
        // Expected structure: PropertyName/RoomName/file.ext
        if (pathParts.length >= 3) {
          room = pathParts[pathParts.length - 2]; // Get the parent folder (room name)
        } else if (pathParts.length === 2) {
          room = pathParts[0]; // Use property name as room if only 1 level deep
        }
      }
      
      // Clean up room name
      room = room.trim() || 'General';
      
      if ((uploadType === 'both' || uploadType === 'images') && isImage) {
        newFiles.push({ file, room, type: 'image' });
      } else if ((uploadType === 'both' || uploadType === 'audio') && isAudio) {
        newFiles.push({ file, room, type: 'audio' });
      }
    }
    
    if (newFiles.length > 0) {
      setFiles(prev => [...prev, ...newFiles]);
      toast({
        title: "Files Added",
        description: `Added ${newFiles.length} file(s) across ${new Set(newFiles.map(f => f.room)).size} room(s)`,
      });
    } else {
      toast({
        title: "No Valid Files",
        description: "Please ensure you're uploading supported file types (images or audio)",
        variant: "destructive",
      });
    }
  };

  const processWithAI = async () => {
    if (!orgId) {
      toast({
        title: "Error",
        description: "Organization not found",
        variant: "destructive",
      });
      return;
    }

    if (!selectedReport) {
      toast({
        title: "No Report Selected",
        description: "Please select a report first",
        variant: "destructive",
      });
      return;
    }

    // Fetch webhook URL from database based on report type
    const selectedReportData = reports.find(r => r.id === selectedReport);
    const isTechnical = selectedReportData?.type === 'technical_machinery';

    const { data: org } = await supabase
      .from('org_safe_view')
      .select('n8n_webhook_url, n8n_technical_webhook_url')
      .eq('id', orgId)
      .single();

    const activeWebhookUrl = isTechnical ? org?.n8n_technical_webhook_url : org?.n8n_webhook_url;

    if (!activeWebhookUrl) {
      toast({
        title: "Webhook Not Configured",
        description: isTechnical 
          ? "Please configure your Technical Machinery webhook URL in Settings → Organization"
          : "Please configure your n8n webhook URL in Settings → Organization",
        variant: "destructive",
      });
      navigate('/settings');
      return;
    }

    if (files.length === 0) {
      toast({
        title: "No Files",
        description: "Please upload files first",
        variant: "destructive",
      });
      return;
    }

    try {
      setProcessing(true);
      setProgress(10);

      // Group files by room first to get room count
      const roomGroups = files.reduce((acc, file) => {
        if (!acc[file.room]) {
          acc[file.room] = [];
        }
        acc[file.room].push(file);
        return acc;
      }, {} as Record<string, UploadedFile[]>);

      // Rooms without media matching the chosen input type are skipped entirely:
      // their files are still stored, but they are not sent to the AI, so their
      // existing report content stays untouched.
      const roomHasMatch = (roomFiles: UploadedFile[]) => {
        if (uploadType === 'images') return roomFiles.some(f => f.type === 'image');
        if (uploadType === 'audio') return roomFiles.some(f => f.type === 'audio');
        return roomFiles.length > 0;
      };
      const eligibleRoomGroups = Object.fromEntries(
        Object.entries(roomGroups).filter(([, roomFiles]) => roomHasMatch(roomFiles))
      ) as Record<string, UploadedFile[]>;
      const skippedRooms = Object.keys(roomGroups).filter(r => !(r in eligibleRoomGroups));

      if (Object.keys(eligibleRoomGroups).length === 0) {
        toast({
          title: "Nothing to process",
          description: `No room has ${uploadType === 'images' ? 'images' : uploadType === 'audio' ? 'audio' : 'media'} for the selected option.`,
          variant: "destructive",
        });
        setProcessing(false);
        setProgress(0);
        return;
      }

      // Create processing job record
      const { data: job, error: jobError } = await supabase
        .from('ai_processing_jobs')
        .insert({
          report_id: selectedReport,
          org_id: orgId,
          status: 'pending',
          file_count: Object.values(eligibleRoomGroups).reduce((n, f) => n + f.length, 0),
          room_count: Object.keys(eligibleRoomGroups).length,
          scope_rooms: skippedRooms.length > 0 ? Object.keys(eligibleRoomGroups) : null
        })
        .select()
        .single();

      if (jobError || !job) {
        console.error('Failed to create job:', jobError);
        throw new Error('Failed to create processing job');
      }

      console.log('Created job:', job.id);
      setProgress(20);

      // Upload files to storage and create media records
      console.log('Uploading files to storage...');
      const mediaRecords = [];
      const failedUploads: string[] = [];
      let roomIndex = 1;
      
      for (const [roomName, roomFiles] of Object.entries(roomGroups)) {
        const imageFiles = roomFiles.filter(f => f.type === 'image');
        const audioFiles = roomFiles.filter(f => f.type === 'audio');

        // Upload images
        for (let i = 0; i < imageFiles.length; i++) {
          const { file } = imageFiles[i];
          // Compress image before storage upload to keep files small (~100-400KB)
          const compressedFile = await compressImage(file, { maxWidth: 1920, maxHeight: 1920, quality: 0.8 });
          const ext = 'jpg'; // compressed output is always JPEG
          const fileName = `${selectedReport}/room${roomIndex}_image${i + 1}.${ext}`;
          
          const { error: uploadError } = await supabase.storage
            .from('property-images')
            .upload(fileName, compressedFile, { upsert: true });

          if (uploadError) {
            console.error('Upload error:', uploadError);
            failedUploads.push(fileName);
          } else {
            const { data: { publicUrl } } = supabase.storage
              .from('property-images')
              .getPublicUrl(fileName);
            
            mediaRecords.push({
              report_id: selectedReport,
              url: publicUrl,
              type: 'image',
              caption: `${roomName} - Image ${i + 1}`,
              room_name: roomName
            });
          }
        }

        // Upload audio files
        for (let i = 0; i < audioFiles.length; i++) {
          const { file } = audioFiles[i];
          const ext = file.name.split('.').pop();
          const fileName = `${selectedReport}/room${roomIndex}_audio${i + 1}.${ext}`;
          
          const { error: uploadError } = await supabase.storage
            .from('property-images')
            .upload(fileName, file, { upsert: true });

          if (uploadError) {
            console.error('Upload error:', uploadError);
            failedUploads.push(fileName);
          } else {
            const { data: { publicUrl } } = supabase.storage
              .from('property-images')
              .getPublicUrl(fileName);
            
            mediaRecords.push({
              report_id: selectedReport,
              url: publicUrl,
              type: 'audio',
              caption: `${roomName} - Audio ${i + 1}`,
              room_name: roomName
            });
          }
        }
        
        roomIndex++;
      }

      // Every file must be safely stored before anything is sent for AI processing.
      if (failedUploads.length > 0) {
        await supabase
          .from('ai_processing_jobs')
          .update({ status: 'failed', error_message: `${failedUploads.length} file uploads failed` })
          .eq('id', job.id);
        throw new Error(`${failedUploads.length} file${failedUploads.length === 1 ? '' : 's'} failed to upload. Nothing was sent for AI processing — please try again.`);
      }

      // Insert media records
      if (mediaRecords.length > 0) {
        const { error: mediaError } = await supabase
          .from('media')
          .insert(mediaRecords);

        if (mediaError) {
          console.error('Failed to create media records:', mediaError);
          await supabase
            .from('ai_processing_jobs')
            .update({ status: 'failed', error_message: 'Failed to save media records' })
            .eq('id', job.id);
          throw new Error('Could not save the uploaded files. Nothing was sent for AI processing — please try again.');
        }
        console.log(`Created ${mediaRecords.length} media records`);
      }

      setProgress(40);

      // compressImage already imported at top level

      const totalRooms = Object.keys(eligibleRoomGroups).length;
      console.log(`Processing ${totalRooms} rooms with n8n webhook (skipped: ${skippedRooms.join(', ') || 'none'})`);

      // Prepare FormData with all rooms
      const formData = new FormData();
      formData.append('job_id', job.id);
      const inputTypeMap: Record<string, string> = {
        'images': 'Images only',
        'audio': 'Audio only',
        'both': 'Images + Audio',
      };
      formData.append('input_type', inputTypeMap[uploadType]);
      formData.append('room_count', String(Object.keys(eligibleRoomGroups).length));
      
      // Add callback URL
      const callbackUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/n8n-callback`;
      formData.append('callback_url', callbackUrl);
      
      // Build template payload from the report's CURRENT sections + items (reflects user edits)
      const { data: reportWithTemplate } = await supabase
        .from('reports')
        .select('template_id, templates(name)')
        .eq('id', selectedReport)
        .single();
      const tplRel: any = reportWithTemplate?.templates;
      const tplObj: any = Array.isArray(tplRel) ? tplRel[0] : tplRel;

      const { data: sectionsData } = await supabase
        .from('report_sections')
        .select('id, title, section_order, items:report_items(name)')
        .eq('report_id', selectedReport)
        .order('section_order');

      const eligibleRoomNames = Object.keys(eligibleRoomGroups);
      const allTemplateRooms = (sectionsData ?? []).map((s: any) => ({
        name: s.title ?? '',
        items: (s.items ?? []).map((it: any) => it.name).filter(Boolean),
      }));
      const scopedTemplateRooms = allTemplateRooms.filter((r: any) => eligibleRoomNames.includes(r.name));
      const templatePayload = {
        name: tplObj?.name ?? null,
        rooms: scopedTemplateRooms.length > 0 ? scopedTemplateRooms : allTemplateRooms,
      };
      formData.append('template', JSON.stringify(templatePayload));
      console.log('Including template with', templatePayload.rooms.length, 'rooms (from report sections)');
      
      // Process all rooms in parallel for much faster performance
      const roomEntries = Object.entries(eligibleRoomGroups);
      
      await Promise.all(roomEntries.map(async ([roomName, roomFiles], idx) => {
        const roomNum = idx + 1;
        console.log(`Preparing room "${roomName}" (room${roomNum}) with ${roomFiles.length} files`);
        
        formData.append(`room${roomNum}_name`, roomName);
        
        const imageFiles = uploadType === 'audio' ? [] : roomFiles.filter(f => f.type === 'image');
        const audioFiles = uploadType === 'images' ? [] : roomFiles.filter(f => f.type === 'audio');
        
        formData.append(`room${roomNum}_image_count`, String(imageFiles.length));
        formData.append(`room${roomNum}_audio_count`, String(audioFiles.length));

        // Compress all images in this room in parallel with timeout.
        // Output is ALWAYS a real JPEG named room{n}_image{i}.jpg with mime image/jpeg
        // so n8n's binary viewer / downstream nodes can render it.
        const compressedImages = await Promise.all(
          imageFiles.map(async ({ file }, i) => {
            const baseName = `room${roomNum}_image${i + 1}`;
            const newName = `${baseName}.jpg`;
            const fieldKey = baseName;

            try {
              const jpeg = await Promise.race([
                toJpegFile(file, baseName),
                new Promise<never>((_, reject) =>
                  setTimeout(() => reject(new Error('Compression timeout')), 30000)
                ),
              ]);
              return { fieldKey, file: jpeg, name: newName };
            } catch (error) {
              console.warn(`Failed to re-encode ${file.name} to JPEG, skipping:`, error);
              return null;
            }
          })
        );

        // Add compressed images to FormData (skip nulls from failed re-encodes)
        for (const entry of compressedImages) {
          if (!entry) continue;
          formData.append(entry.fieldKey, entry.file);
        }

        // Add audio files with correct extension + mime derived from the file itself
        for (let i = 0; i < audioFiles.length; i++) {
          const { file } = audioFiles[i];
          const { ext: aExt, mime: aMime } = audioInfo(file);
          const newName = `room${roomNum}_audio${i + 1}.${aExt}`;
          const fieldKey = `room${roomNum}_audio${i + 1}`;
          formData.append(fieldKey, new File([file], newName, { type: aMime }));
        }
      }));

      setProgress(70);

      // Update job to processing
      await supabase
        .from('ai_processing_jobs')
        .update({ status: 'processing' })
        .eq('id', job.id);

      // Send to n8n - fire and forget but log errors
      console.log('Sending files to n8n webhook...');
      console.log('FormData fields:', Array.from(formData.keys()).join(', '));
      
      fetch(activeWebhookUrl, {
        method: 'POST',
        body: formData,
      }).then(async (response) => {
        console.log('n8n response status:', response.status);
        if (!response.ok) {
          const text = await response.text();
          console.error('n8n error response:', text);
          await supabase
            .from('ai_processing_jobs')
            .update({ status: 'failed', error_message: `n8n returned ${response.status}: ${text.substring(0, 200)}` })
            .eq('id', job.id);
        } else {
          console.log('n8n webhook accepted the request');
        }
      }).catch(error => {
        console.error('n8n request failed:', error);
        supabase
          .from('ai_processing_jobs')
          .update({ status: 'failed', error_message: error.message })
          .eq('id', job.id);
      });

      setProgress(100);
      
      toast({
        title: "Processing Started",
        description: skippedRooms.length > 0
          ? `Processing ${totalRooms} room(s). Left unchanged: ${skippedRooms.join(', ')}. You'll be notified when it's complete.`
          : "AI processing started. You'll receive a notification when it's complete. Feel free to navigate away!",
        duration: 5000,
      });

      // Clear files and reset UI - user can navigate away
      setFiles([]);
      setProcessing(false);
      setProgress(0);
      
      // Navigate to report detail to see job status
      navigate(`/report/${selectedReport}`);

    } catch (error) {
      console.error('Processing error:', error);
      
      toast({
        title: "Processing Failed",
        description: error instanceof Error ? error.message : "An unknown error occurred",
        variant: "destructive",
      });
      
      setProcessing(false);
      setProgress(0);
    }
  };

  const roomCount = new Set(files.map(f => f.room)).size;
  const imageCount = files.filter(f => f.type === 'image').length;
  const audioCount = files.filter(f => f.type === 'audio').length;

  const { t } = useTranslation('common');

  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast({ title: 'Error signing out', variant: 'destructive' });
    } else {
      navigate('/');
    }
  };

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <AppSidebar />
        
        <div className="flex-1 flex flex-col min-w-0">
          {/* Header */}
          <header className="border-b bg-background/80 backdrop-blur-sm sticky top-0 z-50">
            <div className="px-3 sm:px-4 lg:container lg:mx-auto h-14 sm:h-16 flex items-center justify-between">
              <div className="flex items-center gap-2 sm:gap-4">
                <SidebarTrigger />
                <div className="hidden sm:flex items-center cursor-pointer" onClick={() => navigate('/dashboard')}>
                  <Logo className="h-7 sm:h-8" />
                </div>
              </div>
              <div className="flex items-center gap-2 sm:gap-4">
                <NotificationBell />
                <Button variant="ghost" size="sm" onClick={handleSignOut} className="px-2 sm:px-3">
                  <LogOut className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">{t('nav.signOut')}</span>
                </Button>
              </div>
            </div>
          </header>

          {/* Main Content */}
          <main className="flex-1 px-3 sm:px-4 lg:container lg:mx-auto py-4 sm:py-6 lg:py-8 max-w-5xl">
            <div className="mb-6 sm:mb-8">
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
                AI Bulk Upload
              </h1>
              <p className="text-sm sm:text-base text-muted-foreground mt-2">
                Upload images and audio files organized by room for AI-powered item recognition
              </p>
            </div>

        <Card className="border-2 mb-6">
          <CardHeader>
            <CardTitle>Select Report</CardTitle>
            <CardDescription>Choose which report to add AI-detected items to</CardDescription>
          </CardHeader>
          <CardContent>
            {loadingReports ? (
              <p className="text-muted-foreground">Loading reports...</p>
            ) : reports.length === 0 ? (
              <div className="text-center py-4">
                <p className="text-muted-foreground mb-4">No draft reports available</p>
                <Button onClick={() => navigate('/properties')} variant="outline">
                  Create a Report First
                </Button>
              </div>
            ) : (
              <Popover open={openReportCombobox} onOpenChange={setOpenReportCombobox}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={openReportCombobox}
                    className="w-full justify-between"
                  >
                    {selectedReport
                      ? (() => {
                          const report = reports.find((r) => r.id === selectedReport);
                          return report
                            ? `#${report.report_number} - ${report.type} - ${report.properties?.address_line1}, ${report.properties?.city}`
                            : "Select a report...";
                        })()
                      : "Select a report..."}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-full p-0 z-[100]" align="start">
                  <Command>
                    <CommandInput placeholder="Search reports..." />
                    <CommandList>
                      <CommandEmpty>No report found.</CommandEmpty>
                      <CommandGroup>
                        {reports.map((report) => (
                          <CommandItem
                            key={report.id}
                            value={`${report.report_number} ${report.type} ${report.properties?.address_line1} ${report.properties?.city}`}
                            onSelect={() => {
                              setSelectedReport(report.id);
                              setOpenReportCombobox(false);
                            }}
                          >
                            <Check
                              className={cn(
                                "mr-2 h-4 w-4",
                                selectedReport === report.id ? "opacity-100" : "opacity-0"
                              )}
                            />
                            #{report.report_number} - {report.type} - {report.properties?.address_line1}, {report.properties?.city}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            )}
          </CardContent>
        </Card>

        <Card className="border-2 mb-6">
          <CardHeader>
            <CardTitle>Upload Type</CardTitle>
            <CardDescription>Select what type of files you'll be uploading</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <button
                onClick={() => setUploadType('both')}
                className={cn(
                  "relative flex flex-col items-center gap-3 p-6 rounded-lg border-2 transition-all hover:border-primary/50",
                  uploadType === 'both' 
                    ? "border-primary bg-primary/5" 
                    : "border-border bg-background"
                )}
              >
                <div className="flex items-center gap-2">
                  <ImageIcon className="h-5 w-5" />
                  <span className="text-2xl">+</span>
                  <Mic className="h-5 w-5" />
                </div>
                <div className="text-center">
                  <div className="font-semibold">Images + Audio</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    Upload both file types
                  </div>
                </div>
                {uploadType === 'both' && (
                  <div className="absolute top-3 right-3">
                    <div className="h-5 w-5 rounded-full bg-primary flex items-center justify-center">
                      <Check className="h-3 w-3 text-primary-foreground" />
                    </div>
                  </div>
                )}
              </button>

              <button
                onClick={() => setUploadType('images')}
                className={cn(
                  "relative flex flex-col items-center gap-3 p-6 rounded-lg border-2 transition-all hover:border-primary/50",
                  uploadType === 'images' 
                    ? "border-primary bg-primary/5" 
                    : "border-border bg-background"
                )}
              >
                <ImageIcon className="h-8 w-8" />
                <div className="text-center">
                  <div className="font-semibold">Images Only</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    Photos and pictures
                  </div>
                </div>
                {uploadType === 'images' && (
                  <div className="absolute top-3 right-3">
                    <div className="h-5 w-5 rounded-full bg-primary flex items-center justify-center">
                      <Check className="h-3 w-3 text-primary-foreground" />
                    </div>
                  </div>
                )}
              </button>

              <button
                onClick={() => setUploadType('audio')}
                className={cn(
                  "relative flex flex-col items-center gap-3 p-6 rounded-lg border-2 transition-all hover:border-primary/50",
                  uploadType === 'audio' 
                    ? "border-primary bg-primary/5" 
                    : "border-border bg-background"
                )}
              >
                <Mic className="h-8 w-8" />
                <div className="text-center">
                  <div className="font-semibold">Audio Only</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    Voice recordings
                  </div>
                </div>
                {uploadType === 'audio' && (
                  <div className="absolute top-3 right-3">
                    <div className="h-5 w-5 rounded-full bg-primary flex items-center justify-center">
                      <Check className="h-3 w-3 text-primary-foreground" />
                    </div>
                  </div>
                )}
              </button>
            </div>
          </CardContent>
        </Card>

        {/* Upload Mode Tabs */}
        <Tabs value={uploadMode} onValueChange={(v) => setUploadMode(v as 'folder' | 'room-builder')} className="mb-6">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="room-builder" className="gap-2">
              <Smartphone className="h-4 w-4" />
              Room Builder
            </TabsTrigger>
            <TabsTrigger value="folder" className="gap-2" disabled={isMobile}>
              <FolderOpen className="h-4 w-4" />
              Folder Upload
            </TabsTrigger>
          </TabsList>

          <TabsContent value="room-builder" className="mt-4">
            <RoomBuilder 
              files={files} 
              onFilesChange={setFiles} 
              uploadType={uploadType}
            />
          </TabsContent>

          <TabsContent value="folder" className="mt-4">
            <Card className="border-2">
              <CardContent className="pt-6">
                <div
                  onDrop={handleFilesDrop}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  className={cn(
                    "border-2 border-dashed rounded-lg p-12 text-center transition-all cursor-pointer",
                    dragging ? "border-primary bg-primary/5 scale-[1.02]" : "border-border hover:border-primary"
                  )}
                >
                  <Upload className={cn(
                    "h-12 w-12 mx-auto mb-4 transition-colors",
                    dragging ? "text-primary" : "text-muted-foreground"
                  )} />
                  <h3 className="text-xl font-semibold mb-2">
                    Drop your Property Folder here (with Room subfolders)
                  </h3>
                  <p className="text-muted-foreground mb-4">
                    Structure: PropertyName/RoomName/files → files will be auto-grouped by room
                  </p>
                  <div className="text-xs space-y-1 p-3 bg-muted/50 rounded-md max-w-md mx-auto text-left">
                    <p className="font-semibold text-center mb-2">📁 Expected Folder Structure:</p>
                    <code className="block text-muted-foreground">
                      PropertyName/<br/>
                      &nbsp;&nbsp;├─ LivingRoom/ (images/audio)<br/>
                      &nbsp;&nbsp;├─ Bedroom/ (images/audio)<br/>
                      &nbsp;&nbsp;└─ Kitchen/ (images/audio)
                    </code>
                  </div>
                  <input
                    type="file"
                    multiple
                    // @ts-ignore - webkitdirectory is not in TS types but works in browsers
                    webkitdirectory=""
                    onChange={handleFilesSelect}
                    className="hidden"
                    id="folder-input"
                  />
                  <label htmlFor="folder-input">
                    <Button variant="outline" className="cursor-pointer mt-4" asChild>
                      <span>Choose Folder</span>
                    </Button>
                  </label>
                </div>
              </CardContent>
            </Card>
            
            {/* File Manager only for folder mode */}
            {files.length > 0 && (
              <div className="mt-6">
                <FileManager files={files} onFilesChange={setFiles} />
              </div>
            )}
          </TabsContent>
        </Tabs>

        <Card className="border-2 mt-6">
          <CardContent className="pt-6"
>

            {processing && (
              <div className="space-y-2 mb-6">
                <div className="flex items-center justify-between text-sm">
                  <span>Processing with AI...</span>
                  <span>{Math.round(progress)}%</span>
                </div>
                <Progress value={progress} />
              </div>
            )}

            <Button
              onClick={processWithAI}
              disabled={processing || files.length === 0 || !selectedReport}
              size="lg"
              className="w-full"
            >
              {processing ? (
                <>
                  <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-5 w-5 mr-2" />
                  Generate Report with AI
                </>
              )}
            </Button>
          </CardContent>
        </Card>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default AIBulkUpload;
