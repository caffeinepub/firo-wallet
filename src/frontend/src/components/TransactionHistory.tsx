import { ArrowUpRight, ArrowDownLeft, Clock, ExternalLink, AlertCircle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useWalletStore } from '@/lib/walletStore';
import { useTransactionHistory } from '@/hooks/useQueries';

interface TransactionHistoryProps {
  limit?: number;
}

export function TransactionHistory({ limit }: TransactionHistoryProps) {
  const { getCurrentAddress, getActiveAddressType } = useWalletStore();
  const address = getCurrentAddress();
  const addressType = getActiveAddressType();
  const { data: transactions, isLoading } = useTransactionHistory(address, addressType);

  const displayTransactions = limit ? transactions?.slice(0, limit) : transactions;

  const formatDate = (timestamp: number) => {
    return new Date(timestamp * 1000).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatAmount = (amount: string, type: 'send' | 'receive') => {
    const prefix = type === 'send' ? '-' : '+';
    return `${prefix}${amount} FIRO`;
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Transaction History</CardTitle>
            <CardDescription>
              Recent transactions from {addressType === 'spark' ? 'Spark' : 'transparent'} address
            </CardDescription>
          </div>
          <Clock className="h-5 w-5 text-muted-foreground" />
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : !displayTransactions || displayTransactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="rounded-full bg-muted p-4 mb-4">
              <Clock className="h-8 w-8 text-muted-foreground" />
            </div>
            <p className="text-sm font-medium">No transactions yet</p>
            <p className="text-xs text-muted-foreground mt-1">
              Your transaction history will appear here
            </p>
            <Alert variant="default" className="mt-4 border-blue-500/50 bg-blue-500/10">
              <AlertCircle className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <AlertDescription className="text-xs text-blue-800 dark:text-blue-200">
                Transaction data is fetched from live Firo network APIs. If no transactions are shown, the API may have limited data for this address. The backend automatically uses available Firo APIs with fallback for reliability.
              </AlertDescription>
            </Alert>
          </div>
        ) : (
          <ScrollArea className={limit ? 'h-[400px]' : 'h-[600px]'}>
            <div className="space-y-3">
              {displayTransactions.map((tx) => (
                <div
                  key={tx.txid}
                  className="flex items-center gap-4 rounded-lg border p-4 hover:bg-accent/50 transition-colors"
                >
                  <div className={`flex h-10 w-10 items-center justify-center rounded-full ${
                    tx.type === 'send' 
                      ? 'bg-destructive/10 text-destructive' 
                      : 'bg-green-500/10 text-green-500'
                  }`}>
                    {tx.type === 'send' ? (
                      <ArrowUpRight className="h-5 w-5" />
                    ) : (
                      <ArrowDownLeft className="h-5 w-5" />
                    )}
                  </div>
                  
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="font-medium capitalize">{tx.type}</p>
                      <p className={`font-mono font-semibold ${
                        tx.type === 'send' ? 'text-destructive' : 'text-green-500'
                      }`}>
                        {formatAmount(tx.amount, tx.type)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>{formatDate(tx.timestamp)}</span>
                      <Badge variant={tx.confirmations >= 6 ? 'default' : 'secondary'} className="text-xs">
                        {tx.confirmations >= 6 ? 'Confirmed' : `${tx.confirmations} conf.`}
                      </Badge>
                    </div>
                  </div>

                  <Button variant="ghost" size="icon" asChild>
                    <a
                      href={`https://explorer.firo.org/tx/${tx.txid}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="View on Firo Explorer"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </Button>
                </div>
              ))}
            </div>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
}
