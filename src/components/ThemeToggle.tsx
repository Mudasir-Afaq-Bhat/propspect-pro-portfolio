import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';

export const ThemeToggle = () => {
  const { theme, setTheme } = useTheme();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Appearance</CardTitle>
        <CardDescription>
          Customize how the app looks on your device
        </CardDescription>
      </CardHeader>
      <CardContent>
        <RadioGroup value={theme} onValueChange={setTheme} className="space-y-3">
          <div className="flex items-center space-x-3 rounded-lg border border-border p-3 hover:bg-accent/50 transition-colors">
            <RadioGroupItem value="light" id="light" />
            <Label htmlFor="light" className="flex items-center gap-2 cursor-pointer flex-1">
              <Sun className="h-4 w-4" />
              <div>
                <div className="font-medium">Light</div>
                <div className="text-xs text-muted-foreground">Bright and clear interface</div>
              </div>
            </Label>
          </div>
          
          <div className="flex items-center space-x-3 rounded-lg border border-border p-3 hover:bg-accent/50 transition-colors">
            <RadioGroupItem value="dark" id="dark" />
            <Label htmlFor="dark" className="flex items-center gap-2 cursor-pointer flex-1">
              <Moon className="h-4 w-4" />
              <div>
                <div className="font-medium">Dark</div>
                <div className="text-xs text-muted-foreground">Easy on the eyes in low light</div>
              </div>
            </Label>
          </div>

          <div className="flex items-center space-x-3 rounded-lg border border-border p-3 hover:bg-accent/50 transition-colors">
            <RadioGroupItem value="system" id="system" />
            <Label htmlFor="system" className="flex items-center gap-2 cursor-pointer flex-1">
              <div className="h-4 w-4 rounded-full bg-gradient-to-br from-foreground/80 to-muted-foreground/80" />
              <div>
                <div className="font-medium">System</div>
                <div className="text-xs text-muted-foreground">Match your device settings</div>
              </div>
            </Label>
          </div>
        </RadioGroup>
      </CardContent>
    </Card>
  );
};
