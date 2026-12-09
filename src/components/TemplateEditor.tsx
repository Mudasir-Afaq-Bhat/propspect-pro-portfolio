import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Plus, Trash2, GripVertical, ChevronDown, ChevronUp } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface TemplateItem {
  id: string;
  name: string;
  order: number;
}

interface TemplateRoom {
  id: string;
  name: string;
  order: number;
  items: TemplateItem[];
}

interface TemplateEditorProps {
  initialRooms?: TemplateRoom[];
  onChange: (rooms: TemplateRoom[]) => void;
}

const PREDEFINED_TEMPLATES = {
  'blank': { name: 'Blank Template', rooms: [] },
  '1bed': {
    name: '1 Bed Inventory & Check In (1 bed, 1 bath)',
    rooms: [
      {
        name: 'Living Room',
        items: ['Walls', 'Ceiling', 'Flooring', 'Windows', 'Curtains/Blinds', 'Light Fixtures', 'Heating', 'Furniture']
      },
      {
        name: 'Bedroom',
        items: ['Walls', 'Ceiling', 'Flooring', 'Windows', 'Curtains/Blinds', 'Light Fixtures', 'Wardrobes', 'Furniture']
      },
      {
        name: 'Kitchen',
        items: ['Walls', 'Ceiling', 'Flooring', 'Windows', 'Cabinets', 'Countertop', 'Sink', 'Appliances', 'Oven/Hob', 'Refrigerator', 'Dishwasher']
      },
      {
        name: 'Bathroom',
        items: ['Walls', 'Ceiling', 'Flooring', 'Windows', 'Toilet', 'Sink', 'Shower/Bath', 'Mirror', 'Cabinets', 'Extractor Fan']
      },
      {
        name: 'Hallway',
        items: ['Walls', 'Ceiling', 'Flooring', 'Light Fixtures', 'Storage']
      }
    ]
  },
  '2bed': {
    name: '2 Bed Inventory & Check In (2 beds, 2 baths)',
    rooms: [
      {
        name: 'Living Room',
        items: ['Walls', 'Ceiling', 'Flooring', 'Windows', 'Curtains/Blinds', 'Light Fixtures', 'Heating', 'Furniture']
      },
      {
        name: 'Bedroom 1',
        items: ['Walls', 'Ceiling', 'Flooring', 'Windows', 'Curtains/Blinds', 'Light Fixtures', 'Wardrobes', 'Furniture']
      },
      {
        name: 'Bedroom 2',
        items: ['Walls', 'Ceiling', 'Flooring', 'Windows', 'Curtains/Blinds', 'Light Fixtures', 'Wardrobes', 'Furniture']
      },
      {
        name: 'Kitchen',
        items: ['Walls', 'Ceiling', 'Flooring', 'Windows', 'Cabinets', 'Countertop', 'Sink', 'Appliances', 'Oven/Hob', 'Refrigerator', 'Dishwasher']
      },
      {
        name: 'Bathroom 1',
        items: ['Walls', 'Ceiling', 'Flooring', 'Windows', 'Toilet', 'Sink', 'Shower/Bath', 'Mirror', 'Cabinets', 'Extractor Fan']
      },
      {
        name: 'Bathroom 2',
        items: ['Walls', 'Ceiling', 'Flooring', 'Windows', 'Toilet', 'Sink', 'Shower/Bath', 'Mirror', 'Cabinets', 'Extractor Fan']
      },
      {
        name: 'Hallway',
        items: ['Walls', 'Ceiling', 'Flooring', 'Light Fixtures', 'Storage']
      }
    ]
  },
  'checkin': {
    name: 'Pre Tenancy Check',
    rooms: [
      {
        name: 'Schedule of Condition',
        items: ['Type of Property', 'Cleaning Standard', 'Decorative Condition', 'Flooring', 'Windows', 'Furnishings', 'Fixtures and Fittings', 'Curtains and Blinds', 'Sanitary Ware', 'Kitchen Appliances', 'Electric', 'Linen', 'CP12 Gas Certificate', 'Telephone', 'Cable and Satellite', 'Main Switches and Fuses', 'Boiler Location and Gauge Reading', 'Outside Areas', 'Tenant Present', 'Additional Notes']
      }
    ]
  }
};

export const TemplateEditor = ({ initialRooms = [], onChange }: TemplateEditorProps) => {
  const [rooms, setRooms] = useState<TemplateRoom[]>(initialRooms);
  const [expandedRooms, setExpandedRooms] = useState<Record<string, boolean>>({});
  const [selectedPredefined, setSelectedPredefined] = useState<string>('');

  const generateId = () => Math.random().toString(36).substr(2, 9);

  const handleLoadPredefined = (templateKey: string) => {
    if (templateKey === 'blank') {
      setRooms([]);
      onChange([]);
      return;
    }

    const template = PREDEFINED_TEMPLATES[templateKey as keyof typeof PREDEFINED_TEMPLATES];
    if (!template || !('rooms' in template)) return;

    const newRooms: TemplateRoom[] = template.rooms.map((room, idx) => ({
      id: generateId(),
      name: room.name,
      order: idx,
      items: room.items.map((item, itemIdx) => ({
        id: generateId(),
        name: item,
        order: itemIdx
      }))
    }));

    setRooms(newRooms);
    onChange(newRooms);
  };

  const addRoom = () => {
    const newRoom: TemplateRoom = {
      id: generateId(),
      name: `Room ${rooms.length + 1}`,
      order: rooms.length,
      items: []
    };
    const updated = [...rooms, newRoom];
    setRooms(updated);
    onChange(updated);
  };

  const updateRoom = (id: string, name: string) => {
    const updated = rooms.map(r => r.id === id ? { ...r, name } : r);
    setRooms(updated);
    onChange(updated);
  };

  const deleteRoom = (id: string) => {
    const updated = rooms.filter(r => r.id !== id);
    setRooms(updated);
    onChange(updated);
  };

  const moveRoom = (id: string, direction: 'up' | 'down') => {
    const index = rooms.findIndex(r => r.id === id);
    if ((direction === 'up' && index === 0) || (direction === 'down' && index === rooms.length - 1)) return;
    
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    const updated = [...rooms];
    [updated[index], updated[newIndex]] = [updated[newIndex], updated[index]];
    updated.forEach((r, i) => r.order = i);
    setRooms(updated);
    onChange(updated);
  };

  const addItem = (roomId: string) => {
    const updated = rooms.map(room => {
      if (room.id === roomId) {
        return {
          ...room,
          items: [...room.items, {
            id: generateId(),
            name: `Item ${room.items.length + 1}`,
            order: room.items.length
          }]
        };
      }
      return room;
    });
    setRooms(updated);
    onChange(updated);
  };

  const updateItem = (roomId: string, itemId: string, name: string) => {
    const updated = rooms.map(room => {
      if (room.id === roomId) {
        return {
          ...room,
          items: room.items.map(item => item.id === itemId ? { ...item, name } : item)
        };
      }
      return room;
    });
    setRooms(updated);
    onChange(updated);
  };

  const deleteItem = (roomId: string, itemId: string) => {
    const updated = rooms.map(room => {
      if (room.id === roomId) {
        return {
          ...room,
          items: room.items.filter(item => item.id !== itemId)
        };
      }
      return room;
    });
    setRooms(updated);
    onChange(updated);
  };

  const toggleRoomExpanded = (roomId: string) => {
    setExpandedRooms(prev => ({ ...prev, [roomId]: !prev[roomId] }));
  };

  return (
    <div className="space-y-6">
      {/* Predefined Templates Selector */}
      <Card>
        <CardHeader>
          <CardTitle>Start with a Template</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <Select value={selectedPredefined} onValueChange={(value) => {
              setSelectedPredefined(value);
              handleLoadPredefined(value);
            }}>
              <SelectTrigger>
                <SelectValue placeholder="Choose a predefined template or start blank" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(PREDEFINED_TEMPLATES).map(([key, template]) => (
                  <SelectItem key={key} value={key}>
                    {template.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Rooms Editor */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Rooms & Items</CardTitle>
            <Button onClick={addRoom} size="sm" className="gap-2">
              <Plus className="h-4 w-4" />
              Add Room
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {rooms.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <p>No rooms yet. Select a template above or add a room manually.</p>
            </div>
          ) : (
            rooms.map((room, roomIndex) => (
              <Card key={room.id} className="border-2">
                <CardHeader className="pb-3">
                  <div className="flex items-center gap-2">
                    <div className="flex flex-col gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => moveRoom(room.id, 'up')}
                        disabled={roomIndex === 0}
                        className="h-4 px-1"
                      >
                        <ChevronUp className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => moveRoom(room.id, 'down')}
                        disabled={roomIndex === rooms.length - 1}
                        className="h-4 px-1"
                      >
                        <ChevronDown className="h-3 w-3" />
                      </Button>
                    </div>
                    <GripVertical className="h-4 w-4 text-muted-foreground" />
                    <Input
                      value={room.name}
                      onChange={(e) => updateRoom(room.id, e.target.value)}
                      className="flex-1 font-semibold"
                      placeholder="Room name"
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleRoomExpanded(room.id)}
                    >
                      {expandedRooms[room.id] ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => addItem(room.id)}
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => deleteRoom(room.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardHeader>
                {expandedRooms[room.id] && (
                  <CardContent className="pt-0 space-y-2">
                    {room.items.length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-4">
                        No items yet. Click + to add items to this room.
                      </p>
                    ) : (
                      room.items.map((item) => (
                        <div key={item.id} className="flex items-center gap-2 pl-6">
                          <GripVertical className="h-3 w-3 text-muted-foreground" />
                          <Input
                            value={item.name}
                            onChange={(e) => updateItem(room.id, item.id, e.target.value)}
                            className="flex-1"
                            placeholder="Item name"
                            size={50}
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => deleteItem(room.id, item.id)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      ))
                    )}
                  </CardContent>
                )}
              </Card>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
};
