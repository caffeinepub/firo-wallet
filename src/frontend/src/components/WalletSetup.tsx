import { useState, useEffect } from 'react';
import { KeyRound, AlertCircle, LogIn, Info, Shield, Lock, Plus, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useWalletStore } from '@/lib/walletStore';
import { generateWalletKeys, encryptWalletData, decryptWalletData } from '@/lib/crypto';
import { useInternetIdentity } from '@/hooks/useInternetIdentity';
import { useGetUserWalletData, useStoreUserWalletData, useValidateSparkAddress } from '@/hooks/useQueries';
import { toast } from 'sonner';

export function WalletSetup() {
  const [isGenerating, setIsGenerating] = useState(false);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newWalletLabel, setNewWalletLabel] = useState('');
  const [sparkAddress, setSparkAddress] = useState('');
  const [sparkAddressError, setSparkAddressError] = useState<string | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [createMode, setCreateMode] = useState<'transparent' | 'spark'>('transparent');
  
  const { 
    initializeWallet, 
    addWallet, 
    loadDecryptedWallet, 
    encryptedStore,
    getAllWallets,
    getActiveWallet,
  } = useWalletStore();
  
  const { identity, login, loginStatus } = useInternetIdentity();
  const { data: backendWalletData, isLoading: isLoadingWalletData } = useGetUserWalletData();
  const storeWalletMutation = useStoreUserWalletData();
  const validateSparkMutation = useValidateSparkAddress();

  const isAuthenticated = !!identity;
  const isLoggingIn = loginStatus === 'logging-in';
  const principal = identity?.getPrincipal().toString();
  const allWallets = getAllWallets();
  const hasWallets = allWallets.length > 0;

  useEffect(() => {
    console.log('WalletSetup State:', {
      isAuthenticated,
      principal,
      hasWallets,
      walletsCount: allWallets.length,
      activeWalletId: encryptedStore.activeWalletId,
      storedPrincipal: encryptedStore.principal,
    });
  }, [isAuthenticated, principal, hasWallets, allWallets.length, encryptedStore]);

  useEffect(() => {
    if (isAuthenticated && principal && encryptedStore.activeWalletId) {
      const activeWallet = getActiveWallet();
      
      console.log('Auto-decrypt check:', {
        hasActiveWallet: !!activeWallet,
        hasEncryptedData: !!activeWallet?.encryptedData,
        principalMatch: encryptedStore.principal === principal,
      });
      
      if (activeWallet && activeWallet.encryptedData && encryptedStore.principal === principal) {
        setIsDecrypting(true);
        setInitError(null);
        
        console.log('Starting wallet decryption...');
        
        decryptWalletData(activeWallet.encryptedData, principal)
          .then((decryptedData) => {
            if (decryptedData) {
              console.log('Wallet decrypted successfully');
              loadDecryptedWallet(activeWallet.id, decryptedData);
              toast.success('Wallet unlocked successfully!', {
                description: `${activeWallet.label} has been decrypted and loaded.`,
              });
            } else {
              console.error('Decryption returned null');
              setInitError('Failed to decrypt wallet. The encryption key may have changed.');
              toast.error('Failed to decrypt wallet', {
                description: 'Unable to unlock your wallet. You may need to regenerate it.',
              });
            }
          })
          .catch((error) => {
            console.error('Decryption error:', error);
            setInitError(`Decryption failed: ${error.message}`);
            toast.error('Decryption failed', {
              description: 'Unable to unlock your wallet. Please try again or create a new wallet.',
            });
          })
          .finally(() => {
            setIsDecrypting(false);
          });
      } else if (activeWallet && encryptedStore.principal !== principal) {
        console.warn('Principal mismatch - wallet encrypted with different identity');
        setInitError('This wallet was encrypted with a different Internet Identity. Please sign in with the correct identity or create a new wallet.');
      }
    }
  }, [isAuthenticated, principal, encryptedStore.activeWalletId, encryptedStore.principal]);

  const handleLogin = async () => {
    try {
      setInitError(null);
      console.log('Initiating login...');
      await login();
      console.log('Login successful');
    } catch (error: any) {
      console.error('Login error:', error);
      setInitError(`Login failed: ${error.message}`);
      toast.error('Failed to sign in', {
        description: error.message || 'Please try again',
      });
    }
  };

  const handleGenerateWallet = async () => {
    if (!isAuthenticated || !principal) {
      toast.error('Please sign in first', {
        description: 'You need to authenticate with Internet Identity before creating a wallet.',
      });
      return;
    }

    if (!hasWallets) {
      await createWallet('Wallet 1', 'transparent');
    } else {
      setNewWalletLabel(`Wallet ${allWallets.length + 1}`);
      setCreateMode('transparent');
      setShowCreateDialog(true);
    }
  };

  const createWallet = async (label: string, mode: 'transparent' | 'spark') => {
    if (!principal) return;
    
    setIsGenerating(true);
    setInitError(null);
    
    try {
      if (mode === 'spark') {
        // Validate Spark address
        if (!sparkAddress.trim()) {
          toast.error('Please enter a Spark address');
          setIsGenerating(false);
          return;
        }

        console.log('Validating Spark address...');
        try {
          await validateSparkMutation.mutateAsync(sparkAddress.trim());
        } catch (validationError: any) {
          const errorMsg = validationError.message || 'Invalid Spark address format';
          setSparkAddressError(errorMsg);
          toast.error('Invalid Spark address', {
            description: errorMsg,
          });
          setIsGenerating(false);
          return;
        }

        console.log('Spark address validated successfully');

        // Create Spark wallet data (no private key for Spark in this MVP)
        const walletData = {
          regularAddress: '',
          regularPrivateKey: '',
          sparkAddress: sparkAddress.trim(),
          addressType: 'spark' as const,
        };

        console.log('Encrypting Spark wallet data...');
        const encryptedData = await encryptWalletData(walletData, principal);

        const walletId = `wallet-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

        if (!hasWallets) {
          console.log('Initializing first Spark wallet...');
          initializeWallet(walletData, encryptedData, principal);
        } else {
          console.log('Adding additional Spark wallet...');
          addWallet(walletId, label, walletData, encryptedData, principal, 'spark');
        }

        console.log('Storing Spark wallet data in backend...');
        await storeWalletMutation.mutateAsync({
          addresses: [sparkAddress.trim()],
          settings: [],
          addressLabel: label,
          addressType: 'spark',
        });

        console.log('Spark wallet created successfully');

        toast.success('Spark wallet added successfully!', {
          description: `${label} created with Spark address.`,
          duration: 5000,
        });

        setShowCreateDialog(false);
        setNewWalletLabel('');
        setSparkAddress('');
        setSparkAddressError(null);
      } else {
        // Transparent wallet creation (existing logic)
        console.log('Generating transparent wallet keys...');
        
        const walletData = await generateWalletKeys();
        
        console.log('Transparent address generated:', {
          transparentAddress: walletData.regularAddress,
          hasPrivateKey: !!walletData.regularPrivateKey,
        });
        
        console.log('Encrypting wallet data...');
        const encryptedData = await encryptWalletData(walletData, principal);
        
        console.log('Wallet data encrypted');
        
        const walletId = `wallet-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        
        if (!hasWallets) {
          console.log('Initializing first wallet...');
          initializeWallet(walletData, encryptedData, principal);
        } else {
          console.log('Adding additional wallet...');
          addWallet(walletId, label, walletData, encryptedData, principal, 'transparent');
        }

        console.log('Storing wallet data in backend...');
        await storeWalletMutation.mutateAsync({
          addresses: [walletData.regularAddress],
          settings: [],
          addressLabel: label,
          addressType: 'transparent',
        });
        
        console.log('Wallet created successfully');
        
        toast.success('Wallet created successfully!', {
          description: `${label} created with transparent address.`,
          duration: 5000,
        });
        
        setShowCreateDialog(false);
        setNewWalletLabel('');
      }
    } catch (error) {
      console.error('Wallet creation error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      
      setInitError(`Failed to create wallet: ${errorMessage}`);
      toast.error('Failed to generate wallet', {
        description: errorMessage,
        duration: 5000,
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCreateWallet = async () => {
    if (!newWalletLabel.trim()) {
      toast.error('Please enter a wallet label');
      return;
    }
    await createWallet(newWalletLabel.trim(), createMode);
  };

  if (isDecrypting) {
    return (
      <div className="container flex min-h-[calc(100vh-8rem)] items-center justify-center py-12">
        <div className="text-center space-y-4 max-w-md">
          <div className="h-12 w-12 mx-auto animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-lg font-medium">Unlocking your wallet...</p>
          <p className="text-sm text-muted-foreground">Decrypting keys with your Internet Identity</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container flex min-h-[calc(100vh-8rem)] items-center justify-center py-12">
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="text-center space-y-4">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary/60">
            <img src="/assets/generated/firo-logo-transparent.dim_200x200.png" alt="Firo" className="h-16 w-16" />
          </div>
          <h2 className="text-4xl font-bold tracking-tight">Welcome to Firo Wallet</h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            A decentralized wallet supporting both transparent and Spark private addresses with real Firo network integration.
            Your keys are encrypted with your Internet Identity and never leave your browser.
          </p>
        </div>

        {initError && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              <strong>Initialization Error:</strong> {initError}
            </AlertDescription>
          </Alert>
        )}

        <Alert className="border-green-500/50 bg-green-500/5">
          <Shield className="h-4 w-4 text-green-500" />
          <AlertDescription>
            <strong>Real Firo Address Support:</strong> This wallet supports genuine Firo transparent addresses (Base58Check) and Spark private addresses (Bech32m), fully compatible with the Firo network.
          </AlertDescription>
        </Alert>

        <div className="grid gap-6 md:grid-cols-2">
          <Card className="border-2 hover:border-primary/50 transition-colors">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary/50">
                  <KeyRound className="h-5 w-5 text-secondary-foreground" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <CardTitle>Transparent Addresses</CardTitle>
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Info className="h-4 w-4 text-muted-foreground cursor-help" />
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs">
                          <p className="font-semibold mb-1">Transparent Addresses</p>
                          <p className="text-sm mb-2">Public addresses visible on the blockchain:</p>
                          <ul className="text-xs space-y-1">
                            <li>• <strong>"a"</strong> - Standard transparent (34-35 chars, Base58Check)</li>
                            <li>• <strong>"Z"</strong> - Alternative transparent (34-35 chars)</li>
                            <li>• <strong>"EX"</strong> - Exchange addresses (36 chars)</li>
                          </ul>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                  <CardDescription>Public balance, full transaction history</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-center gap-4 mb-4">
                <img 
                  src="/assets/generated/regular-icon-transparent.dim_64x64.png" 
                  alt="Transparent" 
                  className="h-12 w-12 opacity-80"
                />
              </div>
              <p className="text-sm text-muted-foreground text-center">
                Generate authentic Firo transparent addresses using secp256k1 and Base58Check encoding.
              </p>
            </CardContent>
          </Card>

          <Card className="border-2 hover:border-primary/50 transition-colors">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-500/20">
                  <Sparkles className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <CardTitle>Spark Private Addresses</CardTitle>
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Info className="h-4 w-4 text-muted-foreground cursor-help" />
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs">
                          <p className="font-semibold mb-1">Spark Private Addresses</p>
                          <p className="text-sm mb-2">Enhanced privacy addresses:</p>
                          <ul className="text-xs space-y-1">
                            <li>• <strong>"sm"</strong> - Spark addresses (Bech32m encoding)</li>
                            <li>• Private balance and transaction history</li>
                            <li>• Import existing Spark addresses</li>
                          </ul>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                  <CardDescription>Private balance, enhanced privacy</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-center gap-4 mb-4">
                <img 
                  src="/assets/generated/spark-icon.dim_64x64.png" 
                  alt="Spark" 
                  className="h-12 w-12 opacity-80"
                />
              </div>
              <p className="text-sm text-muted-foreground text-center">
                Import your existing Spark addresses for private balance viewing and transaction history.
              </p>
            </CardContent>
          </Card>
        </div>

        <Alert className="border-purple-500/50 bg-purple-500/5">
          <Shield className="h-4 w-4 text-purple-500" />
          <AlertDescription>
            <strong>How Your Keys Are Protected:</strong>
            <ul className="mt-2 space-y-1 text-sm">
              <li>• Transparent private keys generated using secp256k1 (same as Bitcoin/Firo)</li>
              <li>• Spark addresses imported and stored securely</li>
              <li>• Keys encrypted with AES-GCM using Internet Identity-derived key</li>
              <li>• Multiple wallets supported per Internet Identity</li>
              <li>• All keys stored locally in browser, never transmitted</li>
            </ul>
          </AlertDescription>
        </Alert>

        <div className="flex flex-col items-center gap-4">
          {!isAuthenticated ? (
            <>
              <p className="text-sm text-muted-foreground text-center">
                Sign in with Internet Identity to create or access your wallets
              </p>
              <Button
                size="lg"
                onClick={handleLogin}
                disabled={isLoggingIn}
                className="min-w-[200px]"
              >
                {isLoggingIn ? (
                  <>
                    <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    Signing in...
                  </>
                ) : (
                  <>
                    <LogIn className="mr-2 h-5 w-5" />
                    Sign In with Internet Identity
                  </>
                )}
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground text-center">
                {hasWallets 
                  ? `You have ${allWallets.length} wallet${allWallets.length > 1 ? 's' : ''}. Create another or continue to dashboard.`
                  : "You're signed in. Generate your first wallet to get started."
                }
              </p>
              <Button
                size="lg"
                onClick={handleGenerateWallet}
                disabled={isGenerating || storeWalletMutation.isPending}
                className="min-w-[200px]"
              >
                {isGenerating || storeWalletMutation.isPending ? (
                  <>
                    <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Plus className="mr-2 h-5 w-5" />
                    {hasWallets ? 'Create New Wallet' : 'Generate First Wallet'}
                  </>
                )}
              </Button>
            </>
          )}
        </div>
      </div>

      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create New Wallet</DialogTitle>
            <DialogDescription>
              Choose wallet type and enter a label to help you identify it.
            </DialogDescription>
          </DialogHeader>
          <Tabs value={createMode} onValueChange={(v) => setCreateMode(v as 'transparent' | 'spark')}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="transparent">Transparent</TabsTrigger>
              <TabsTrigger value="spark">Spark Private</TabsTrigger>
            </TabsList>
            <TabsContent value="transparent" className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="wallet-label">Wallet Label</Label>
                <Input
                  id="wallet-label"
                  placeholder="e.g., Savings, Trading, Personal"
                  value={newWalletLabel}
                  onChange={(e) => setNewWalletLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleCreateWallet();
                    }
                  }}
                />
              </div>
              <Alert>
                <Info className="h-4 w-4" />
                <AlertDescription>
                  A new transparent address will be generated with full send/receive capabilities.
                </AlertDescription>
              </Alert>
            </TabsContent>
            <TabsContent value="spark" className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="wallet-label-spark">Wallet Label</Label>
                <Input
                  id="wallet-label-spark"
                  placeholder="e.g., Private Savings, Spark Wallet"
                  value={newWalletLabel}
                  onChange={(e) => setNewWalletLabel(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="spark-address">Spark Address</Label>
                <Input
                  id="spark-address"
                  placeholder="sm..."
                  value={sparkAddress}
                  onChange={(e) => {
                    setSparkAddress(e.target.value);
                    setSparkAddressError(null);
                  }}
                  className={sparkAddressError ? 'border-destructive' : ''}
                />
                {sparkAddressError && (
                  <p className="text-sm text-destructive">{sparkAddressError}</p>
                )}
              </div>
              <Alert className="border-amber-500/50 bg-amber-500/10">
                <AlertCircle className="h-4 w-4 text-amber-600" />
                <AlertDescription className="text-amber-800 dark:text-amber-200">
                  <strong>Import Only:</strong> Paste your existing Spark address to view balance and transaction history. Sending from Spark addresses is not yet supported in this version.
                </AlertDescription>
              </Alert>
            </TabsContent>
          </Tabs>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setShowCreateDialog(false);
              setSparkAddress('');
              setSparkAddressError(null);
            }}>
              Cancel
            </Button>
            <Button onClick={handleCreateWallet} disabled={isGenerating}>
              {isGenerating ? (
                <>
                  <div className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  Creating...
                </>
              ) : (
                createMode === 'spark' ? 'Import Spark Wallet' : 'Create Wallet'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
