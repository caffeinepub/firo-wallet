import { useState } from 'react';
import { Wallet, LogOut, Plus, Trash2, Edit2, Check, X, MessageCircle, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useWalletStore } from '@/lib/walletStore';
import { useInternetIdentity } from '@/hooks/useInternetIdentity';
import { BalanceCard } from './BalanceCard';
import { AddressCard } from './AddressCard';
import { SendTransaction } from './SendTransaction';
import { TransactionHistory } from './TransactionHistory';
import { NodeStatusIndicator } from './NodeStatusIndicator';
import { ChatPanel } from './ChatPanel';
import { SocialPanel } from './SocialPanel';
import { generateWalletKeys, encryptWalletData, decryptWalletData } from '@/lib/crypto';
import { useStoreUserWalletData, useActiveChats, useValidateSparkAddress } from '@/hooks/useQueries';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';

export function WalletDashboard() {
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showRenameDialog, setShowRenameDialog] = useState(false);
  const [walletToDelete, setWalletToDelete] = useState<string | null>(null);
  const [walletToRename, setWalletToRename] = useState<string | null>(null);
  const [newWalletLabel, setNewWalletLabel] = useState('');
  const [sparkAddress, setSparkAddress] = useState('');
  const [sparkAddressError, setSparkAddressError] = useState<string | null>(null);
  const [renameLabel, setRenameLabel] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [createMode, setCreateMode] = useState<'transparent' | 'spark'>('transparent');
  
  const {
    walletData,
    switchWallet,
    getActiveWallet,
    getAllWallets,
    deleteWallet,
    updateWalletLabel,
    addWallet,
    loadDecryptedWallet,
    getActiveAddressType,
  } = useWalletStore();
  
  const { identity, clear } = useInternetIdentity();
  const queryClient = useQueryClient();
  const storeWalletMutation = useStoreUserWalletData();
  const validateSparkMutation = useValidateSparkAddress();
  const { data: activeChats = [] } = useActiveChats();
  
  const principal = identity?.getPrincipal().toString();
  const activeWallet = getActiveWallet();
  const allWallets = getAllWallets();
  const unreadChatsCount = activeChats.length;
  const activeAddressType = getActiveAddressType();

  const handleSignOut = async () => {
    await clear();
    queryClient.clear();
  };

  const handleSwitchWallet = async (walletId: string) => {
    const wallet = allWallets.find(w => w.id === walletId);
    if (!wallet || !principal) return;

    try {
      switchWallet(walletId);
      
      const decryptedData = await decryptWalletData(wallet.encryptedData, principal);
      if (decryptedData) {
        loadDecryptedWallet(walletId, decryptedData);
        toast.success('Wallet switched successfully', {
          description: `Now using ${wallet.label}`,
        });
      }
    } catch (error) {
      toast.error('Failed to switch wallet', {
        description: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  const handleCreateWallet = async () => {
    if (!newWalletLabel.trim() || !principal) {
      toast.error('Please enter a wallet label');
      return;
    }

    setIsCreating(true);
    
    try {
      if (createMode === 'spark') {
        // Validate Spark address
        if (!sparkAddress.trim()) {
          toast.error('Please enter a Spark address');
          setIsCreating(false);
          return;
        }

        try {
          await validateSparkMutation.mutateAsync(sparkAddress.trim());
        } catch (validationError: any) {
          const errorMsg = validationError.message || 'Invalid Spark address format';
          setSparkAddressError(errorMsg);
          toast.error('Invalid Spark address', {
            description: errorMsg,
          });
          setIsCreating(false);
          return;
        }

        // Create Spark wallet data
        const walletData = {
          regularAddress: '',
          regularPrivateKey: '',
          sparkAddress: sparkAddress.trim(),
          addressType: 'spark' as const,
        };

        const encryptedData = await encryptWalletData(walletData, principal);
        const walletId = `wallet-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        
        addWallet(walletId, newWalletLabel.trim(), walletData, encryptedData, principal, 'spark');

        await storeWalletMutation.mutateAsync({
          addresses: [sparkAddress.trim()],
          settings: [],
          addressLabel: newWalletLabel.trim(),
          addressType: 'spark',
        });

        toast.success('Spark wallet added successfully!', {
          description: `${newWalletLabel.trim()} created with Spark address.`,
        });

        setShowCreateDialog(false);
        setNewWalletLabel('');
        setSparkAddress('');
        setSparkAddressError(null);
      } else {
        // Transparent wallet creation
        const walletData = await generateWalletKeys();
        
        const encryptedData = await encryptWalletData(walletData, principal);
        const walletId = `wallet-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        
        addWallet(walletId, newWalletLabel.trim(), walletData, encryptedData, principal, 'transparent');

        await storeWalletMutation.mutateAsync({
          addresses: [walletData.regularAddress],
          settings: [],
          addressLabel: newWalletLabel.trim(),
          addressType: 'transparent',
        });
        
        toast.success('Wallet created successfully!', {
          description: `${newWalletLabel.trim()} created with transparent address.`,
        });
        
        setShowCreateDialog(false);
        setNewWalletLabel('');
      }
    } catch (error) {
      console.error('Wallet creation error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      
      toast.error('Failed to generate wallet', {
        description: errorMessage,
      });
    } finally {
      setIsCreating(false);
    }
  };

  const handleDeleteWallet = () => {
    if (!walletToDelete) return;

    const wallet = allWallets.find(w => w.id === walletToDelete);
    if (!wallet) return;

    deleteWallet(walletToDelete);
    setShowDeleteDialog(false);
    setWalletToDelete(null);
    
    toast.success('Wallet deleted', {
      description: `${wallet.label} has been removed`,
    });
  };

  const handleRenameWallet = () => {
    if (!walletToRename || !renameLabel.trim()) return;

    updateWalletLabel(walletToRename, renameLabel.trim());
    setShowRenameDialog(false);
    setWalletToRename(null);
    setRenameLabel('');
    
    toast.success('Wallet renamed successfully');
  };

  const openDeleteDialog = (walletId: string) => {
    setWalletToDelete(walletId);
    setShowDeleteDialog(true);
  };

  const openRenameDialog = (walletId: string) => {
    const wallet = allWallets.find(w => w.id === walletId);
    if (wallet) {
      setWalletToRename(walletId);
      setRenameLabel(wallet.label);
      setShowRenameDialog(true);
    }
  };

  if (!walletData) {
    return (
      <div className="container py-12">
        <Alert>
          <AlertDescription>
            Loading wallet data...
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const walletTypeIcon = activeAddressType === 'spark' 
    ? '/assets/generated/spark-icon.dim_64x64.png'
    : '/assets/generated/regular-icon-transparent.dim_64x64.png';
  
  const walletTypeLabel = activeAddressType === 'spark' ? 'Spark / Private' : 'Transparent';

  return (
    <div className="container py-8 space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">Firo Wallet</h1>
          <p className="text-muted-foreground mt-2">
            Privacy-focused cryptocurrency wallet with social features
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setIsChatOpen(!isChatOpen)}
            className="relative"
          >
            <MessageCircle className="mr-2 h-4 w-4" />
            Messages
            {unreadChatsCount > 0 && (
              <Badge variant="destructive" className="absolute -top-2 -right-2 h-5 w-5 p-0 flex items-center justify-center text-xs">
                {unreadChatsCount}
              </Badge>
            )}
          </Button>
          <Button variant="outline" onClick={handleSignOut}>
            <LogOut className="mr-2 h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wallet className="h-5 w-5" />
              Active Wallet
            </CardTitle>
            <CardDescription>Select and manage your wallets</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Current Wallet</Label>
              <Select value={activeWallet?.id} onValueChange={handleSwitchWallet}>
                <SelectTrigger>
                  <SelectValue placeholder="Select wallet" />
                </SelectTrigger>
                <SelectContent>
                  {allWallets.map((wallet) => (
                    <SelectItem key={wallet.id} value={wallet.id}>
                      <div className="flex items-center gap-2">
                        {wallet.addressType === 'spark' && <Sparkles className="h-3 w-3 text-purple-600" />}
                        {wallet.label}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {activeWallet && (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openRenameDialog(activeWallet.id)}
                  className="flex-1"
                >
                  <Edit2 className="mr-2 h-4 w-4" />
                  Rename
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openDeleteDialog(activeWallet.id)}
                  className="flex-1"
                  disabled={allWallets.length === 1}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete
                </Button>
              </div>
            )}

            <Button
              variant="default"
              size="sm"
              onClick={() => {
                setNewWalletLabel(`Wallet ${allWallets.length + 1}`);
                setCreateMode('transparent');
                setShowCreateDialog(true);
              }}
              className="w-full"
            >
              <Plus className="mr-2 h-4 w-4" />
              Create New Wallet
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wallet className="h-5 w-5" />
              {walletTypeLabel}
            </CardTitle>
            <CardDescription>
              {activeAddressType === 'spark' ? 'Spark private wallet' : 'Firo transparent wallet'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3 p-4 rounded-xl bg-gradient-to-br from-muted/50 to-muted/30 border">
              <img src={walletTypeIcon} alt={walletTypeLabel} className="h-10 w-10" />
              <div>
                <p className="text-sm font-semibold">{walletTypeLabel}</p>
                <p className="text-xs text-muted-foreground">
                  {activeAddressType === 'spark' ? 'Private balance' : 'Public balance'}
                </p>
              </div>
              {activeAddressType === 'spark' && (
                <img 
                  src="/assets/generated/private-badge.dim_32x32.png" 
                  alt="Private" 
                  className="h-6 w-6 ml-auto"
                />
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <NodeStatusIndicator />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <BalanceCard />
          <AddressCard />
        </div>
        <div className="space-y-6">
          {activeAddressType === 'spark' ? (
            <Card>
              <CardHeader>
                <CardTitle>Send FIRO</CardTitle>
                <CardDescription>Transaction sending</CardDescription>
              </CardHeader>
              <CardContent>
                <Alert className="border-amber-500/50 bg-amber-500/10">
                  <AlertDescription className="text-amber-800 dark:text-amber-200">
                    <strong>Spark Sending Not Available:</strong> Sending transactions from Spark addresses is not yet supported in this version. You can view your balance and transaction history, but cannot send funds from Spark addresses at this time.
                  </AlertDescription>
                </Alert>
              </CardContent>
            </Card>
          ) : (
            <SendTransaction />
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <TransactionHistory />
        <SocialPanel />
      </div>

      <ChatPanel isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} />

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
            <Button onClick={handleCreateWallet} disabled={isCreating}>
              {isCreating ? (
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

      <Dialog open={showRenameDialog} onOpenChange={setShowRenameDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename Wallet</DialogTitle>
            <DialogDescription>
              Enter a new label for this wallet.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="rename-label">Wallet Label</Label>
              <Input
                id="rename-label"
                value={renameLabel}
                onChange={(e) => setRenameLabel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleRenameWallet();
                  }
                }}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRenameDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleRenameWallet}>
              <Check className="mr-2 h-4 w-4" />
              Rename
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Wallet</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this wallet? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <Alert variant="destructive">
            <AlertDescription>
              <strong>Warning:</strong> Make sure you have backed up your private keys before deleting this wallet.
              Once deleted, you will not be able to recover your funds without the private keys.
            </AlertDescription>
          </Alert>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>
              <X className="mr-2 h-4 w-4" />
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteWallet}>
              <Trash2 className="mr-2 h-4 w-4" />
              Delete Wallet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
