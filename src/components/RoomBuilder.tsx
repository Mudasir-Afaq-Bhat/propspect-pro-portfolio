import { useState, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { 
  Trash2, 
  Image, 
  Music, 
  Edit2, 
  Check, 
  X, 
  Plus, 
  FolderPlus,
  ChevronDown,
  ChevronUp,
  Camera,
  Mic
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';

interface UploadedFile {
  file: File;
  room: string;
  type: 'image' | 'audio';
}

interface RoomBuilderProps {
  files: UploadedFile[];
  onFilesChange: (files: UploadedFile[]) => void;
  uploadType: 'both' | 'images' | 'audio';
}

export function RoomBuilder({ files, onFilesChange, uploadType }: RoomBuilderProps) {
  const [rooms, setRooms] = useState<string[]>([]);
  const [editingRoom, setEditingRoom] = useState<string | null>(null);
  const [newRoomName, setNewRoomName] = useState('');
  const [showAddRoomDialog, setShowAddRoomDialog] = useState(false);
  const [addRoomInput, setAddRoomInput] = useState('');
  const [expandedRooms, setExpandedRooms] = useState<Set<string>>(new Set());
  
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Get unique rooms from files and manual rooms
  const allRooms = [...new Set([...rooms, ...files.map(f => f.room)])];

  // Group files by room
  const roomGroups = files.reduce((acc, file) => {
    if (!acc[file.room]) {
      acc[file.room] = [];
    }
    acc[file.room].push(file);
    return acc;
  }, {} as Record<string, UploadedFile[]>);

  const handleAddRoom = () => {
    const trimmedName = addRoomInput.trim();
    if (!trimmedName) return;
    
    if (!rooms.includes(trimmedName) && !roomGroups[trimmedName]) {
      setRooms(prev => [...prev, trimmedName]);
      setExpandedRooms(prev => new Set([...prev, trimmedName]));
    }
    setAddRoomInput('');
    setShowAddRoomDialog(false);
  };

  const handleDeleteFile = (fileToDelete: UploadedFile) => {
    onFilesChange(files.filter(f => f.file !== fileToDelete.file));
  };

  const handleDeleteRoom = (roomName: string) => {
    onFilesChange(files.filter(f => f.room !== roomName));
    setRooms(prev => prev.filter(r => r !== roomName));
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
    setRooms(prev => prev.map(r => r === oldName ? newRoomName.trim() : r));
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

  const toggleRoom = (roomName: string) => {
    setExpandedRooms(prev => {
      const next = new Set(prev);
      if (next.has(roomName)) {
        next.delete(roomName);
      } else {
        next.add(roomName);
      }
      return next;
    });
  };

  const handleAddFilesToRoom = (roomName: string, newFiles: FileList | null) => {
    if (!newFiles) return;

    const addedFiles: UploadedFile[] = [];
    
    for (const file of Array.from(newFiles)) {
      const isImage = file.type.startsWith('image/');
      const isAudio = file.type.startsWith('audio/');
      
      if ((uploadType === 'both' || uploadType === 'images') && isImage) {
        addedFiles.push({ file, room: roomName, type: 'image' });
      } else if ((uploadType === 'both' || uploadType === 'audio') && isAudio) {
        addedFiles.push({ file, room: roomName, type: 'audio' });
      }
    }

    if (addedFiles.length > 0) {
      onFilesChange([...files, ...addedFiles]);
    }
  };

  const getAcceptTypes = () => {
    if (uploadType === 'images') return 'image/*';
    if (uploadType === 'audio') return 'audio/*';
    return 'image/*,audio/*';
  };

  const roomCount = allRooms.length;
  const imageCount = files.filter(f => f.type === 'image').length;
  const audioCount = files.filter(f => f.type === 'audio').length;

  const quickRoomSuggestions = [
    'Living Room', 'Kitchen', 'Bedroom', 'Bathroom', 
    'Hallway', 'Garden', 'Garage', 'Dining Room'
  ];

  return (
    <Card className="border-2">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <CardTitle className="text-lg">Room Builder</CardTitle>
          <div className="flex gap-2 flex-wrap text-sm">
            <Badge variant="outline" className="gap-1">
              🛏️ {roomCount}
            </Badge>
            <Badge variant="outline" className="gap-1">
              📸 {imageCount}
            </Badge>
            <Badge variant="outline" className="gap-1">
              🔊 {audioCount}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Add Room Button */}
        <Dialog open={showAddRoomDialog} onOpenChange={setShowAddRoomDialog}>
          <DialogTrigger asChild>
            <Button variant="outline" className="w-full gap-2">
              <FolderPlus className="h-4 w-4" />
              Add Room
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add New Room</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <Input
                placeholder="Enter room name..."
                value={addRoomInput}
                onChange={(e) => setAddRoomInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddRoom();
                }}
                autoFocus
              />
              
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">Quick add:</p>
                <div className="flex flex-wrap gap-2">
                  {quickRoomSuggestions
                    .filter(r => !allRooms.includes(r))
                    .slice(0, 6)
                    .map(room => (
                      <Button
                        key={room}
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setRooms(prev => [...prev, room]);
                          setExpandedRooms(prev => new Set([...prev, room]));
                          setShowAddRoomDialog(false);
                        }}
                      >
                        {room}
                      </Button>
                    ))
                  }
                </div>
              </div>

              <Button onClick={handleAddRoom} className="w-full" disabled={!addRoomInput.trim()}>
                Add Room
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Rooms List */}
        <ScrollArea className="max-h-[500px]">
          <div className="space-y-3 pr-2">
            {allRooms.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <FolderPlus className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p>No rooms yet</p>
                <p className="text-sm">Tap "Add Room" to get started</p>
              </div>
            ) : (
              allRooms.map((roomName) => {
                const roomFiles = roomGroups[roomName] || [];
                const isExpanded = expandedRooms.has(roomName);
                const roomImages = roomFiles.filter(f => f.type === 'image');
                const roomAudios = roomFiles.filter(f => f.type === 'audio');

                return (
                  <Collapsible
                    key={roomName}
                    open={isExpanded}
                    onOpenChange={() => toggleRoom(roomName)}
                  >
                    <div className="border rounded-lg overflow-hidden">
                      {/* Room Header */}
                      <div className="flex items-center justify-between p-3 bg-muted/30">
                        {editingRoom === roomName ? (
                          <div className="flex items-center gap-2 flex-1">
                            <Input
                              value={newRoomName}
                              onChange={(e) => setNewRoomName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleRenameRoom(roomName);
                                if (e.key === 'Escape') cancelEditing();
                              }}
                              className="h-8 max-w-[200px]"
                              autoFocus
                            />
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              onClick={() => handleRenameRoom(roomName)}
                            >
                              <Check className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              onClick={cancelEditing}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        ) : (
                          <>
                            <CollapsibleTrigger asChild>
                              <button className="flex items-center gap-2 flex-1 text-left">
                                {isExpanded ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                                <span className="font-medium">{roomName}</span>
                                <Badge variant="secondary" className="text-xs">
                                  {roomFiles.length}
                                </Badge>
                              </button>
                            </CollapsibleTrigger>
                            <div className="flex gap-1">
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                onClick={() => startEditingRoom(roomName)}
                              >
                                <Edit2 className="h-3 w-3" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-destructive hover:text-destructive"
                                onClick={() => handleDeleteRoom(roomName)}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </>
                        )}
                      </div>

                      {/* Expanded Content */}
                      <CollapsibleContent>
                        <div className="p-3 space-y-3 border-t">
                          {/* Add Files Buttons */}
                          <div className="flex gap-2 flex-wrap">
                            {(uploadType === 'both' || uploadType === 'images') && (
                              <>
                                <input
                                  type="file"
                                  accept="image/*"
                                  multiple
                                  className="hidden"
                                  ref={el => fileInputRefs.current[`${roomName}-images`] = el}
                                  onChange={(e) => handleAddFilesToRoom(roomName, e.target.files)}
                                />
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="gap-2 flex-1"
                                  onClick={() => fileInputRefs.current[`${roomName}-images`]?.click()}
                                >
                                  <Camera className="h-4 w-4" />
                                  Add Photos
                                </Button>
                              </>
                            )}
                            {(uploadType === 'both' || uploadType === 'audio') && (
                              <>
                                <input
                                  type="file"
                                  accept="audio/*"
                                  multiple
                                  className="hidden"
                                  ref={el => fileInputRefs.current[`${roomName}-audio`] = el}
                                  onChange={(e) => handleAddFilesToRoom(roomName, e.target.files)}
                                />
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="gap-2 flex-1"
                                  onClick={() => fileInputRefs.current[`${roomName}-audio`]?.click()}
                                >
                                  <Mic className="h-4 w-4" />
                                  Add Audio
                                </Button>
                              </>
                            )}
                          </div>

                          {/* Files Grid */}
                          {roomFiles.length > 0 ? (
                            <div className="space-y-2">
                              {/* Image Thumbnails */}
                              {roomImages.length > 0 && (
                                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                                  {roomImages.map((file, idx) => (
                                    <div
                                      key={idx}
                                      className="relative aspect-square rounded-md overflow-hidden border bg-muted group"
                                    >
                                      <img
                                        src={URL.createObjectURL(file.file)}
                                        alt={file.file.name}
                                        className="w-full h-full object-cover"
                                      />
                                      <Button
                                        size="icon"
                                        variant="destructive"
                                        className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                                        onClick={() => handleDeleteFile(file)}
                                      >
                                        <X className="h-3 w-3" />
                                      </Button>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Audio Files */}
                              {roomAudios.length > 0 && (
                                <div className="space-y-1">
                                  {roomAudios.map((file, idx) => (
                                    <div
                                      key={idx}
                                      className="flex items-center gap-2 p-2 rounded border bg-muted/50"
                                    >
                                      <Music className="h-4 w-4 text-primary flex-shrink-0" />
                                      <span className="text-sm truncate flex-1">
                                        {file.file.name}
                                      </span>
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        className="h-6 w-6"
                                        onClick={() => handleDeleteFile(file)}
                                      >
                                        <X className="h-3 w-3" />
                                      </Button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ) : (
                            <p className="text-sm text-muted-foreground text-center py-4">
                              No files yet. Tap the buttons above to add.
                            </p>
                          )}
                        </div>
                      </CollapsibleContent>
                    </div>
                  </Collapsible>
                );
              })
            )}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
