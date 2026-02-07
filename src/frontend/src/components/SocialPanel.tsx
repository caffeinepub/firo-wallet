import { useState } from 'react';
import { Users, UserPlus, UserMinus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import {
  useFollowers,
  useFollowing,
  useFollowWallet,
  useUnfollowWallet,
  useUserMemberships,
  useJoinWalletMembership,
  useLeaveWalletMembership,
  useWalletMembers,
  useGetUserProfile,
} from '@/hooks/useQueries';
import { useWalletStore } from '@/lib/walletStore';
import { Principal } from '@icp-sdk/core/principal';
import { toast } from 'sonner';

export function SocialPanel() {
  const [searchPrincipal, setSearchPrincipal] = useState('');
  const [selectedWalletForMembers, setSelectedWalletForMembers] = useState<string | null>(null);

  const { data: followers = [] } = useFollowers();
  const { data: following = [] } = useFollowing();
  const { data: memberships = [] } = useUserMemberships();
  const { getCurrentAddress } = useWalletStore();

  const followMutation = useFollowWallet();
  const unfollowMutation = useUnfollowWallet();
  const joinMembershipMutation = useJoinWalletMembership();
  const leaveMembershipMutation = useLeaveWalletMembership();

  const currentAddress = getCurrentAddress();

  const handleFollow = async () => {
    if (!searchPrincipal.trim()) {
      toast.error('Please enter a Principal ID');
      return;
    }

    try {
      const principal = Principal.fromText(searchPrincipal.trim());
      await followMutation.mutateAsync(principal);
      toast.success('Successfully followed wallet');
      setSearchPrincipal('');
    } catch (error) {
      toast.error('Failed to follow wallet', {
        description: error instanceof Error ? error.message : 'Invalid Principal ID',
      });
    }
  };

  const handleUnfollow = async (principal: Principal) => {
    try {
      await unfollowMutation.mutateAsync(principal);
      toast.success('Unfollowed wallet');
    } catch (error) {
      toast.error('Failed to unfollow wallet', {
        description: error instanceof Error ? error.message : 'Please try again',
      });
    }
  };

  const handleJoinMembership = async () => {
    if (!currentAddress) {
      toast.error('No active wallet');
      return;
    }

    try {
      await joinMembershipMutation.mutateAsync(currentAddress);
      toast.success('Joined wallet membership');
    } catch (error) {
      toast.error('Failed to join membership', {
        description: error instanceof Error ? error.message : 'Please try again',
      });
    }
  };

  const handleLeaveMembership = async (walletAddress: string) => {
    try {
      await leaveMembershipMutation.mutateAsync(walletAddress);
      toast.success('Left wallet membership');
    } catch (error) {
      toast.error('Failed to leave membership', {
        description: error instanceof Error ? error.message : 'Please try again',
      });
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <img src="/assets/generated/social-icon-transparent.dim_64x64.png" alt="Social" className="h-8 w-8" />
          <div>
            <CardTitle>Social</CardTitle>
            <CardDescription>Follow wallets and join communities</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="following" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="following">Following</TabsTrigger>
            <TabsTrigger value="followers">Followers</TabsTrigger>
            <TabsTrigger value="memberships">Memberships</TabsTrigger>
          </TabsList>

          <TabsContent value="following" className="space-y-4">
            <div className="space-y-2">
              <div className="flex gap-2">
                <Input
                  placeholder="Enter Principal ID to follow"
                  value={searchPrincipal}
                  onChange={(e) => setSearchPrincipal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleFollow();
                  }}
                />
                <Button onClick={handleFollow} disabled={followMutation.isPending}>
                  <UserPlus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <Separator />

            <ScrollArea className="h-[300px]">
              {following.length === 0 ? (
                <div className="text-center py-8 text-sm text-muted-foreground">
                  You're not following anyone yet
                </div>
              ) : (
                <div className="space-y-2">
                  {following.map((principal) => (
                    <UserCard
                      key={principal.toString()}
                      principal={principal}
                      action={
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleUnfollow(principal)}
                          disabled={unfollowMutation.isPending}
                        >
                          <UserMinus className="h-4 w-4" />
                        </Button>
                      }
                    />
                  ))}
                </div>
              )}
            </ScrollArea>
          </TabsContent>

          <TabsContent value="followers" className="space-y-4">
            <ScrollArea className="h-[350px]">
              {followers.length === 0 ? (
                <div className="text-center py-8 text-sm text-muted-foreground">
                  No followers yet
                </div>
              ) : (
                <div className="space-y-2">
                  {followers.map((principal) => (
                    <UserCard key={principal.toString()} principal={principal} />
                  ))}
                </div>
              )}
            </ScrollArea>
          </TabsContent>

          <TabsContent value="memberships" className="space-y-4">
            <div>
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={handleJoinMembership}
                disabled={joinMembershipMutation.isPending || !currentAddress}
              >
                <Users className="mr-2 h-4 w-4" />
                Join Current Wallet Membership
              </Button>
            </div>

            <Separator />

            <ScrollArea className="h-[300px]">
              {memberships.length === 0 ? (
                <div className="text-center py-8 text-sm text-muted-foreground">
                  You haven't joined any memberships yet
                </div>
              ) : (
                <div className="space-y-2">
                  {memberships.map((address) => (
                    <MembershipCard
                      key={address}
                      walletAddress={address}
                      onLeave={() => handleLeaveMembership(address)}
                      onViewMembers={() => setSelectedWalletForMembers(address)}
                      isLeaving={leaveMembershipMutation.isPending}
                    />
                  ))}
                </div>
              )}
            </ScrollArea>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

function UserCard({
  principal,
  action,
}: {
  principal: Principal;
  action?: React.ReactNode;
}) {
  const { data: profile } = useGetUserProfile(principal);

  return (
    <div className="flex items-center gap-3 p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors">
      <Avatar className="h-10 w-10">
        <AvatarImage src={profile?.avatarUrl} />
        <AvatarFallback>
          {profile?.name?.charAt(0).toUpperCase() || 'U'}
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 min-w-0">
        <p className="font-medium text-sm">{profile?.name || 'Unknown User'}</p>
        <p className="text-xs text-muted-foreground truncate">
          {principal.toString()}
        </p>
      </div>
      {action}
    </div>
  );
}

function MembershipCard({
  walletAddress,
  onLeave,
  onViewMembers,
  isLeaving,
}: {
  walletAddress: string;
  onLeave: () => void;
  onViewMembers: () => void;
  isLeaving: boolean;
}) {
  const { data: members = [] } = useWalletMembers(walletAddress);

  return (
    <div className="p-3 rounded-lg border bg-card space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <p className="font-medium text-sm truncate">{walletAddress}</p>
          <p className="text-xs text-muted-foreground">
            {members.length} {members.length === 1 ? 'member' : 'members'}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onLeave}
          disabled={isLeaving}
        >
          Leave
        </Button>
      </div>
      <Button
        variant="outline"
        size="sm"
        className="w-full"
        onClick={onViewMembers}
      >
        <Users className="mr-2 h-4 w-4" />
        View Members
      </Button>
    </div>
  );
}

