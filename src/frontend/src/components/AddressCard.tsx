import { useState } from 'react';
import { Copy, Check, QrCode, Eye, EyeOff, Info } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Badge } from '@/components/ui/badge';
import { useWalletStore } from '@/lib/walletStore';
import { toast } from 'sonner';

export function AddressCard() {
  const { getCurrentAddress, getActiveAddressType } = useWalletStore();
  const [copied, setCopied] = useState(false);
  const [showFull, setShowFull] = useState(false);
  const address = getCurrentAddress();
  const addressType = getActiveAddressType();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      toast.success('Address copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      toast.error('Failed to copy address');
    }
  };

  const truncateAddress = (addr: string) => {
    if (showFull) return addr;
    return `${addr.slice(0, 12)}...${addr.slice(-12)}`;
  };

  const addressInfo = addressType === 'spark' ? {
    prefix: 'sm',
    encoding: 'Bech32m',
    description: 'Spark addresses provide enhanced privacy with private balance and transaction history',
    length: 'Variable length',
    privacy: 'Private',
    verified: true,
    icon: '/assets/generated/spark-icon.dim_64x64.png',
    label: 'Spark / Private',
  } : {
    prefix: 'a, Z, or EX',
    encoding: 'Base58Check',
    description: 'Transparent addresses are publicly visible on the blockchain',
    length: '34-36 characters',
    privacy: 'Publicly visible',
    verified: true,
    icon: '/assets/generated/regular-icon-transparent.dim_64x64.png',
    label: 'Transparent',
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <CardTitle>Your Address</CardTitle>
              {addressInfo.verified && (
                <Badge variant="outline" className="text-green-600 border-green-600">
                  ✓ Valid
                </Badge>
              )}
              {addressType === 'spark' && (
                <img 
                  src="/assets/generated/private-badge.dim_32x32.png" 
                  alt="Private" 
                  className="h-5 w-5"
                />
              )}
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="h-4 w-4 text-muted-foreground cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs">
                    <p className="font-semibold mb-1">{addressInfo.label} Address</p>
                    <p className="text-sm mb-2">{addressInfo.description}</p>
                    <div className="space-y-1 text-xs">
                      <p><strong>Prefix:</strong> {addressInfo.prefix}</p>
                      <p><strong>Encoding:</strong> {addressInfo.encoding}</p>
                      <p><strong>Length:</strong> {addressInfo.length}</p>
                      <p><strong>Privacy:</strong> {addressInfo.privacy}</p>
                    </div>
                    <p className="text-xs mt-2 text-muted-foreground">
                      Compatible with Campfire API and explorer.firo.org.
                    </p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
            <CardDescription>
              {addressInfo.label} receiving address
            </CardDescription>
          </div>
          <img 
            src={addressInfo.icon}
            alt={addressInfo.label} 
            className="h-8 w-8 opacity-70"
          />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg bg-muted p-4 font-mono text-xs break-all">
          {truncateAddress(address)}
        </div>
        
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopy}
            className="flex-1"
          >
            {copied ? (
              <>
                <Check className="mr-2 h-4 w-4" />
                Copied
              </>
            ) : (
              <>
                <Copy className="mr-2 h-4 w-4" />
                Copy
              </>
            )}
          </Button>
          
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowFull(!showFull)}
          >
            {showFull ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </Button>

          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <QrCode className="h-4 w-4" />
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>QR Code</DialogTitle>
              </DialogHeader>
              <div className="flex flex-col items-center gap-4 py-4">
                <div className="rounded-lg bg-white p-4">
                  <div className="h-64 w-64 flex items-center justify-center border-2 border-dashed border-muted-foreground/25">
                    <p className="text-sm text-muted-foreground text-center px-4">
                      QR Code generation would be implemented here
                    </p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground text-center max-w-sm break-all font-mono">
                  {address}
                </p>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </CardContent>
    </Card>
  );
}
