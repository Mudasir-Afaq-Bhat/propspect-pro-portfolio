import { useRef, useState } from 'react';
import SignatureCanvas from 'react-signature-canvas';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Eraser, Check, Loader2, PenTool } from 'lucide-react';

interface SignaturePadProps {
  onSign: (signatureDataUrl: string, name: string) => Promise<void>;
  signerRole?: string;
  declaration?: string;
}

export const SignaturePad = ({ 
  onSign, 
  signerRole = 'tenant',
  declaration = 'I confirm that I have reviewed this report and agree to its contents.'
}: SignaturePadProps) => {
  const sigCanvasRef = useRef<SignatureCanvas>(null);
  const [name, setName] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  const handleClear = () => {
    sigCanvasRef.current?.clear();
    setHasDrawn(false);
  };

  const handleSubmit = async () => {
    if (!sigCanvasRef.current || sigCanvasRef.current.isEmpty()) {
      return;
    }

    if (!name.trim()) {
      return;
    }

    if (!agreed) {
      return;
    }

    setSubmitting(true);
    try {
      const dataUrl = sigCanvasRef.current.toDataURL('image/png');
      await onSign(dataUrl, name.trim());
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit = hasDrawn && name.trim() && agreed && !submitting;

  return (
    <Card className="border-2 border-primary/20">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PenTool className="h-5 w-5 text-primary" />
          Sign This Report
        </CardTitle>
        <CardDescription>
          Please read and sign below to confirm your agreement
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Declaration */}
        <div className="bg-secondary/50 rounded-lg p-4">
          <p className="text-sm font-medium mb-2 capitalize">{signerRole} Declaration</p>
          <p className="text-sm text-muted-foreground">{declaration}</p>
        </div>

        {/* Name Input */}
        <div className="space-y-2">
          <Label htmlFor="signer-name">Your Full Name</Label>
          <Input
            id="signer-name"
            placeholder="Enter your full legal name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        {/* Signature Canvas */}
        <div className="space-y-2">
          <Label>Your Signature</Label>
          <div className="border-2 border-dashed rounded-lg bg-white dark:bg-gray-950 relative">
            <SignatureCanvas
              ref={sigCanvasRef}
              canvasProps={{
                className: 'w-full h-40 cursor-crosshair',
                style: { width: '100%', height: '160px' }
              }}
              backgroundColor="transparent"
              penColor="#1e40af"
              onBegin={() => setHasDrawn(true)}
            />
            {!hasDrawn && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <p className="text-muted-foreground text-sm">Draw your signature here</p>
              </div>
            )}
          </div>
          <Button 
            type="button" 
            variant="outline" 
            size="sm" 
            onClick={handleClear}
            disabled={!hasDrawn}
          >
            <Eraser className="h-4 w-4 mr-2" />
            Clear Signature
          </Button>
        </div>

        {/* Agreement Checkbox */}
        <div className="flex items-start space-x-3">
          <Checkbox
            id="agree-terms"
            checked={agreed}
            onCheckedChange={(checked) => setAgreed(checked === true)}
          />
          <label
            htmlFor="agree-terms"
            className="text-sm leading-tight cursor-pointer"
          >
            I confirm that the information above is accurate and I agree to the declaration stated above.
            I understand that this electronic signature is legally binding.
          </label>
        </div>

        {/* Submit Button */}
        <Button 
          onClick={handleSubmit} 
          disabled={!canSubmit}
          className="w-full"
          size="lg"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Signing...
            </>
          ) : (
            <>
              <Check className="h-4 w-4 mr-2" />
              Sign Report
            </>
          )}
        </Button>

        <p className="text-xs text-center text-muted-foreground">
          By signing, you acknowledge that this digital signature is equivalent to a handwritten signature.
        </p>
      </CardContent>
    </Card>
  );
};
