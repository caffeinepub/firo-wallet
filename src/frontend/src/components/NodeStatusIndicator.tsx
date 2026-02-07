import { useState } from 'react';
import { Server, CheckCircle2, XCircle, AlertCircle, ChevronDown, ChevronUp, Star } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { FIRO_NODES, getCachedNode, getNodeDisplayName } from '@/lib/nodeManager';
import { useNodeConnectionStatus } from '@/hooks/useQueries';

export function NodeStatusIndicator() {
  const [isOpen, setIsOpen] = useState(false);
  const { data: nodeStatus, isLoading } = useNodeConnectionStatus();
  const cachedNode = getCachedNode();

  const getNodeStatus = (nodeUrl: string): boolean | undefined => {
    if (!nodeStatus) return undefined;
    const status = nodeStatus.find(([url]) => url === nodeUrl);
    return status ? status[1] : undefined;
  };

  const connectedCount = nodeStatus?.filter(([, connected]) => connected).length || 0;
  const totalCount = FIRO_NODES.length;
  const allDisconnected = connectedCount === 0 && !isLoading;

  // Check if Campfire (primary) is connected
  const campfireNode = FIRO_NODES.find(n => n.type === 'campfire');
  const campfireStatus = campfireNode ? getNodeStatus(campfireNode.url) : undefined;

  return (
    <Card className={`border-2 ${allDisconnected ? 'border-destructive/50' : 'border-primary/30'}`}>
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${
                allDisconnected ? 'bg-destructive/10' : 'bg-primary/10'
              }`}>
                <Server className={`h-5 w-5 ${allDisconnected ? 'text-destructive' : 'text-primary'}`} />
              </div>
              <div>
                <CardTitle className="text-lg">Firo Network Nodes</CardTitle>
                <CardDescription>
                  {isLoading ? 'Checking connection...' : `${connectedCount} of ${totalCount} nodes reachable`}
                  {campfireStatus && !isLoading && (
                    <span className="ml-2 text-primary">• Campfire connected</span>
                  )}
                </CardDescription>
              </div>
            </div>
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="sm">
                {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </Button>
            </CollapsibleTrigger>
          </div>
        </CardHeader>
        <CollapsibleContent>
          <CardContent className="space-y-3">
            {allDisconnected && (
              <div className="rounded-lg bg-destructive/10 border border-destructive/30 p-4 mb-4">
                <div className="flex items-start gap-3">
                  <AlertCircle className="h-5 w-5 text-destructive mt-0.5" />
                  <div>
                    <p className="font-semibold text-destructive">All Firo nodes unreachable</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Try again later. Check your internet connection.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {cachedNode && (
              <div className="rounded-lg bg-primary/5 border border-primary/20 p-3 mb-2">
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-primary border-primary">
                    Cached Priority
                  </Badge>
                  <span className="text-sm font-medium">{getNodeDisplayName(cachedNode)}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Last successful connection - will be tried first
                </p>
              </div>
            )}

            <div className="space-y-2">
              {FIRO_NODES.map((node) => {
                const status = getNodeStatus(node.url);
                const isCached = cachedNode?.url === node.url;
                const isPrimary = node.type === 'campfire';
                
                return (
                  <div
                    key={node.url}
                    className={`flex items-center justify-between p-3 rounded-lg border ${
                      isCached ? 'bg-primary/5 border-primary/30' : 
                      isPrimary ? 'bg-primary/5 border-primary/20' : 
                      'bg-muted/30 border-border'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {status === undefined ? (
                        <div className="h-2 w-2 rounded-full bg-muted-foreground animate-pulse" />
                      ) : status ? (
                        <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400" />
                      ) : (
                        <XCircle className="h-4 w-4 text-destructive" />
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium">{getNodeDisplayName(node)}</p>
                          {isPrimary && (
                            <Star className="h-3 w-3 text-primary fill-primary" />
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {node.type === 'campfire' ? 'Campfire API (Primary)' : 
                           node.type === 'explorer' ? 'Explorer API (Fallback)' : 
                           'API Endpoint'} • Priority {node.priority}
                        </p>
                      </div>
                    </div>
                    <Badge variant={status ? 'default' : 'destructive'} className="text-xs">
                      {status === undefined ? 'Checking...' : status ? 'Connected' : 'Disconnected'}
                    </Badge>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t text-xs text-muted-foreground">
              <p>
                The wallet automatically tries nodes in priority order starting with Campfire API. Successful connections are cached for faster future access.
              </p>
            </div>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
