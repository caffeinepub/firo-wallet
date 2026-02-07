import { Wallet, RefreshCw, TrendingUp, TrendingDown, Eye, EyeOff, AlertCircle, Server } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useWalletStore } from '@/lib/walletStore';
import { useBalance } from '@/hooks/useQueries';
import { toast } from 'sonner';
import { useState } from 'react';

export function BalanceCard() {
  const { getCurrentAddress, getActiveAddressType } = useWalletStore();
  const [showBalance, setShowBalance] = useState(true);
  const currentAddress = getCurrentAddress();
  const addressType = getActiveAddressType();
  
  const { data: balance, isLoading, refetch, isRefetching } = useBalance(currentAddress, addressType);

  const handleRefresh = async () => {
    try {
      await refetch();
      const nodeName = balance?.nodeName || 'Firo network';
      toast.success(`Balance updated from ${nodeName}`);
    } catch (error) {
      toast.error('Failed to refresh balance. All Firo nodes may be unreachable.');
    }
  };

  const getSourceLabel = (source?: string, nodeName?: string) => {
    if (nodeName) return nodeName;
    switch (source) {
      case 'multi-node':
        return 'Firo Network';
      case 'client-side':
        return 'Offline';
      default:
        return 'Firo Network';
    }
  };

  const walletTypeIcon = addressType === 'spark' 
    ? '/assets/generated/spark-icon.dim_64x64.png'
    : '/assets/generated/regular-icon-transparent.dim_64x64.png';
  
  const walletTypeLabel = addressType === 'spark' ? 'Spark / Private' : 'Transparent';

  return (
    <Card className="border-2 shadow-lg">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-md">
              <Wallet className="h-6 w-6 text-primary-foreground" />
            </div>
            <div>
              <CardTitle className="text-xl">Balance</CardTitle>
              <CardDescription className="flex items-center gap-2">
                {walletTypeLabel} balance
                {balance?.nodeName && (
                  <Badge variant="outline" className="text-xs">
                    <Server className="h-3 w-3 mr-1" />
                    {balance.nodeName}
                  </Badge>
                )}
              </CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowBalance(!showBalance)}
              className="h-9 w-9"
            >
              {showBalance ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleRefresh}
              disabled={isRefetching}
              className="h-9 w-9"
            >
              <RefreshCw className={`h-4 w-4 ${isRefetching ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {isLoading ? (
          <Skeleton className="h-16 w-full" />
        ) : (
          <div className="space-y-3">
            <div className="text-5xl font-bold tracking-tight">
              {showBalance ? (
                <>
                  {balance?.balance || '0.00000000'} <span className="text-2xl text-muted-foreground font-normal">FIRO</span>
                </>
              ) : (
                <span className="text-4xl">••••••••</span>
              )}
            </div>
            {showBalance && balance?.usdValue && (
              <div className="flex items-center gap-3 text-base text-muted-foreground">
                <span>≈ ${parseFloat(balance.usdValue).toFixed(2)} USD</span>
                {balance.change24h !== undefined && (
                  <Badge variant="outline" className={`gap-1 ${balance.change24h >= 0 ? 'border-green-500/30 text-green-600 dark:text-green-400' : 'border-red-500/30 text-red-600 dark:text-red-400'}`}>
                    {balance.change24h >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                    {Math.abs(balance.change24h).toFixed(2)}%
                  </Badge>
                )}
              </div>
            )}
          </div>
        )}

        {balance?.isLimited && balance.limitedReason && (
          <Alert variant="default" className="border-amber-500/50 bg-amber-500/10">
            <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <AlertDescription className="text-sm text-amber-800 dark:text-amber-200">
              <div>
                <strong>Limited Data:</strong> {balance.limitedReason}
              </div>
              <div className="mt-2 text-xs">
                Multi-node connection attempted across all Firo endpoints
              </div>
            </AlertDescription>
          </Alert>
        )}

        <div className="space-y-3 pt-6 border-t">
          <div className="flex items-center justify-between p-4 rounded-xl bg-gradient-to-br from-muted/50 to-muted/30 border hover:border-primary/30 transition-colors">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-background/80 flex items-center justify-center">
                <img 
                  src={walletTypeIcon}
                  alt={walletTypeLabel} 
                  className="h-6 w-6"
                />
              </div>
              <div>
                <p className="text-sm font-semibold">{walletTypeLabel}</p>
                <p className="text-xs text-muted-foreground">
                  {addressType === 'spark' ? 'Private balance' : 'Public balance'}
                </p>
              </div>
            </div>
            <div className="text-right">
              {isLoading ? (
                <Skeleton className="h-6 w-28" />
              ) : (
                <>
                  <p className="text-lg font-bold">
                    {showBalance ? balance?.balance || '0.00000000' : '••••••••'}
                  </p>
                  <p className="text-xs text-muted-foreground">FIRO</p>
                </>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
