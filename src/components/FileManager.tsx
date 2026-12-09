import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Trash2, Image, Music, Edit2, Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface UploadedFile {
  file: File;
  room: string;
  type: 'image' | 'audio';
}

interface FileManagerProps {
  files: UploadedFile[];
  onFilesChange: (files: UploadedFile[]) => void;
}

export function FileManager({ files, onFilesChange }: FileManagerProps) {
  const [editingRoom, setEditingRoom] = useState<string | null>(null);
  const [newRoomName, setNewRoomName] = useState('');

  // Group files by room
  const roomGroups = files.reduce((acc, file) => {
    if (!acc[file.room]) {
      acc[file.room] = [];
    }
    acc[file.room].push(file);
    return acc;
  }, {} as Record<string, UploadedFile[]>);

  const handleDeleteFile = (fileToDelete: UploadedFile) => {
    onFilesChange(files.filter(f => f.file !== fileToDelete.file));
  };

  const handleDeleteRoom = (roomName: string) => {
    onFilesChange(files.filter(f => f.room !== roomName));
  };

  const handleRenameRoom = (oldName: string) => {
    if (!newRoomName.trim() || newRoomName === oldName) {
      setEditingRoom(null);
      setNewRoomName('');
      return;
    }

    const updatedFiles = files.map(f => 
      f.room === oldName ? { ...f, room: newRoomName.trim() } : f
    );
    
    onFilesChange(updatedFiles);
    setEditingRoom(null);
    setNewRoomName('');
  };

  const startEditingRoom = (roomName: string) => {
    setEditingRoom(roomName);
    setNewRoomName(roomName);
  };

  const cancelEditing = () => {
    setEditingRoom(null);
    setNewRoomName('');
  };

  const roomCount = Object.keys(roomGroups).length;
  const imageCount = files.filter(f => f.type === 'image').length;
  const audioCount = files.filter(f => f.type === 'audio').length;

  if (files.length === 0) {
    return null;
  }

  return (
    <Card className="border-2">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Uploaded Files</CardTitle>
          <div className="flex gap-4 text-sm">
            <Badge variant="outline" className="gap-1">
              🛏️ Rooms: <strong>{roomCount}</strong>
            </Badge>
            <Badge variant="outline" className="gap-1">
              📸 Images: <strong>{imageCount}</strong>
            </Badge>
            <Badge variant="outline" className="gap-1">
              🔊 Audios: <strong>{audioCount}</strong>
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[400px] pr-4">
          <div className="space-y-4">
            {Object.entries(roomGroups).map(([roomName, roomFiles]) => (
              <div key={roomName} className="border rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  {editingRoom === roomName ? (
                    <div className="flex items-center gap-2 flex-1">
                      <Input
                        value={newRoomName}
                        onChange={(e) => setNewRoomName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleRenameRoom(roomName);
                          if (e.key === 'Escape') cancelEditing();
                        }}
                        className="max-w-xs"
                        autoFocus
                      />
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleRenameRoom(roomName)}
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={cancelEditing}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <>
                      <h3 className="font-semibold text-lg flex items-center gap-2">
                        {roomName}
                        <Badge variant="secondary">
                          {roomFiles.length} file{roomFiles.length !== 1 ? 's' : ''}
                        </Badge>
                      </h3>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => startEditingRoom(roomName)}
                        >
                          <Edit2 className="h-4 w-4 mr-1" />
                          Rename
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDeleteRoom(roomName)}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4 mr-1" />
                          Delete Room
                        </Button>
                      </div>
                    </>
                  )}
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {roomFiles.map((file, idx) => (
                    <div
                      key={idx}
                      className={cn(
                        "flex items-center gap-3 p-2 rounded border bg-card hover:bg-accent/50 transition-colors"
                      )}
                    >
                      {file.type === 'image' ? (
                        <Image className="h-5 w-5 text-primary flex-shrink-0" />
                      ) : (
                        <Music className="h-5 w-5 text-accent flex-shrink-0" />
                      )}
                      
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">
                          {file.file.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {(file.file.size / 1024).toFixed(2)} KB
                        </p>
                      </div>
                      
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleDeleteFile(file)}
                        className="flex-shrink-0 h-8 w-8"
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
