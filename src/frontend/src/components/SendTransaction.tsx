import { useState, useEffect } from 'react';
import { Send, AlertCircle, Info } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useSendTransaction } from '@/hooks/useQueries';
import { useWalletStore } from '@/lib/walletStore';
import { validateFiroAddress, getFiroAddressValidationError, getAddressType } from '@/lib/crypto';
import { toast } from 'sonner';

export function SendTransaction() {
  const [recipient, setRecipient] = useState('');
  const [amount, setAmount] = useState('');
  const [fee, setFee] = useState('0.0001');
  const [recipientError, setRecipientError] = useState<string | null>(null);
  const { mutate: sendTransaction, isPending } = useSendTransaction();
  const { getActiveAddressType } = useWalletStore();
  
  const addressType = getActiveAddressType();
  const isSparkWallet = addressType === 'spark';

  useEffect(() => {
    if (!recipient) {
      setRecipientError(null);
      return;
    }

    const error = getFiroAddressValidationError(recipient);
    setRecipientError(error);
  }, [recipient]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();

    // Defensive check - should not be called for Spark wallets
    if (isSparkWallet) {
      toast.error('Sending not supported', {
        description: 'Spark wallet sending is not available in this version.',
      });
      return;
    }

    if (!recipient || !amount) {
      toast.error('Please fill in all required fields');
      return;
    }

    if (recipientError) {
      toast.error('Invalid recipient address', {
        description: recipientError,
      });
      return;
    }

    if (!validateFiroAddress(recipient)) {
      toast.error('Invalid recipient address', {
        description: 'Please enter a valid Firo transparent address (a, Z, or EX)',
      });
      return;
    }

    const amountNum = parseFloat(amount);
    const feeNum = parseFloat(fee);

    if (isNaN(amountNum) || amountNum <= 0) {
      toast.error('Please enter a valid amount');
      return;
    }

    if (isNaN(feeNum) || feeNum < 0) {
      toast.error('Please enter a valid fee');
      return;
    }

    sendTransaction(
      {
        recipient,
        amount: amountNum,
        fee: feeNum,
      },
      {
        onSuccess: (txid) => {
          toast.success('Transaction sent successfully!', {
            description: `Transaction ID: ${txid.slice(0, 16)}...`,
          });
          setRecipient('');
          setAmount('');
        },
        onError: (error) => {
          const errorMsg = error instanceof Error ? error.message : 'Unknown error occurred';
          toast.error('Transaction failed', {
            description: errorMsg.includes('Connecting to') || errorMsg.includes('firo.org')
              ? 'Firo network API unavailable. Please check your connection and try again.'
              : errorMsg,
          });
        },
      }
    );
  };

  const isRecipientValid = recipient && !recipientError;
  const recipientAddressType = recipient ? getAddressType(recipient) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Send FIRO</CardTitle>
        <CardDescription>
          Send FIRO to transparent addresses
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSend} className="space-y-6">
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Transactions are signed locally in your browser. Your private keys never leave your device.
            </AlertDescription>
          </Alert>

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Label htmlFor="recipient">Recipient Address</Label>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="h-4 w-4 text-muted-foreground cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent className="max-w-xs">
                    <p className="font-semibold mb-1">Valid Address Formats:</p>
                    <ul className="text-sm space-y-1">
                      <li>• <strong>Transparent:</strong> "a", "Z" (34-35 chars) or "EX" (36 chars)</li>
                    </ul>
                    <p className="text-xs mt-2 text-muted-foreground">
                      Compatible with Campfire API and explorer.firo.org.
                    </p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
            <Input
              id="recipient"
              placeholder="Enter address (a..., Z..., EX...)"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              className={`font-mono text-sm ${recipientError ? 'border-destructive focus-visible:ring-destructive' : ''}`}
            />
            
            {recipientError && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{recipientError}</AlertDescription>
              </Alert>
            )}
            {isRecipientValid && (
              <div className="flex items-center gap-2 text-sm text-green-600 dark:text-green-400">
                <div className="h-2 w-2 rounded-full bg-green-600 dark:bg-green-400" />
                <span>
                  Valid {recipientAddressType === 'transparent' ? 'transparent' : ''} address
                </span>
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="amount">Amount (FIRO)</Label>
              <Input
                id="amount"
                type="number"
                step="0.00000001"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="fee">Network Fee (FIRO)</Label>
              <Input
                id="fee"
                type="number"
                step="0.00000001"
                placeholder="0.0001"
                value={fee}
                onChange={(e) => setFee(e.target.value)}
              />
            </div>
          </div>

          <div className="rounded-lg bg-muted p-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Amount:</span>
              <span className="font-medium">{amount || '0.00'} FIRO</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Network Fee:</span>
              <span className="font-medium">{fee} FIRO</span>
            </div>
            <div className="border-t border-border pt-2 flex justify-between font-semibold">
              <span>Total:</span>
              <span>{(parseFloat(amount || '0') + parseFloat(fee)).toFixed(8)} FIRO</span>
            </div>
          </div>

          <Button type="submit" className="w-full" disabled={isPending || !!recipientError}>
            {isPending ? (
              <>
                <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                Sending...
              </>
            ) : (
              <>
                <Send className="mr-2 h-4 w-4" />
                Send Transaction
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
