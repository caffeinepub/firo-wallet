import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useActor } from './useActor';
import { useInternetIdentity } from './useInternetIdentity';
import { signTransaction } from '@/lib/crypto';
import { useWalletStore } from '@/lib/walletStore';
import type { UserProfile, UserWalletData, ChatMessage, Conversation } from '@/backend';
import { Principal } from '@icp-sdk/core/principal';

interface Balance {
  balance: string;
  usdValue?: string;
  change24h?: number;
  isLimited?: boolean;
  limitedReason?: string;
  source?: string;
  nodeName?: string;
}

interface Transaction {
  txid: string;
  type: 'send' | 'receive';
  amount: string;
  timestamp: number;
  confirmations: number;
  from?: string;
  to?: string;
}

interface SendTransactionParams {
  recipient: string;
  amount: number;
  fee: number;
}

/**
 * Parse balance response from Firo APIs
 */
function parseBalanceResponse(response: string): Balance {
  try {
    // Try parsing as plain number first
    const numericBalance = parseFloat(response);
    if (!isNaN(numericBalance)) {
      return {
        balance: numericBalance.toFixed(8),
        source: 'Campfire API',
      };
    }

    // Try parsing as JSON
    const data = JSON.parse(response);
    
    // Check for error responses
    if (data.error) {
      console.warn(`Balance fetch error: ${data.error}`);
      return {
        balance: '0.00000000',
        isLimited: true,
        limitedReason: `API error: ${data.error}. Multi-node fallback attempted starting from Campfire.`,
        source: 'client-side',
      };
    }
    
    // Handle various response formats
    let balanceValue = 0;
    
    if (typeof data === 'number') {
      balanceValue = data;
    } else if (data.result !== undefined) {
      balanceValue = parseFloat(data.result);
    } else if (data.balance !== undefined) {
      balanceValue = parseFloat(data.balance);
    } else if (data.confirmed !== undefined) {
      balanceValue = parseFloat(data.confirmed);
    } else if (data.balanceSat !== undefined) {
      balanceValue = parseFloat(data.balanceSat) / 100000000;
    } else {
      console.warn('Unknown balance response format:', data);
      return {
        balance: '0.00000000',
        isLimited: true,
        limitedReason: 'Unable to parse balance data from API. Multi-node fallback attempted starting from Campfire.',
        source: 'client-side',
      };
    }
    
    const balance = balanceValue.toFixed(8);
    
    return {
      balance,
      usdValue: data.usdValue,
      change24h: data.change24h,
      source: data.source || 'Campfire API',
      nodeName: data.nodeName || 'Campfire',
    };
  } catch (error) {
    console.error('Failed to parse balance response:', error);
    return {
      balance: '0.00000000',
      isLimited: true,
      limitedReason: 'Failed to fetch balance data. Multi-node fallback attempted starting from Campfire.',
      source: 'client-side',
    };
  }
}

/**
 * Parse transaction history response from Firo APIs
 */
function parseTransactionHistoryResponse(response: string, address: string): Transaction[] {
  try {
    const data = JSON.parse(response);
    
    if (data.error) {
      console.warn(`Transaction history fetch error: ${data.error}`);
      return [];
    }
    
    let transactions: any[] = [];
    
    // Handle various API formats
    if (data.txs && Array.isArray(data.txs)) {
      transactions = data.txs;
    } else if (data.items && Array.isArray(data.items)) {
      transactions = data.items;
    } else if (Array.isArray(data)) {
      transactions = data;
    } else if (data.result && Array.isArray(data.result)) {
      transactions = data.result;
    } else if (data.transactions && Array.isArray(data.transactions)) {
      transactions = data.transactions;
    } else {
      console.warn('Unknown transaction history response format:', data);
      return [];
    }
    
    return transactions.map((tx: any): Transaction => {
      const isSend = tx.type === 'send' || 
                     tx.direction === 'out' ||
                     (tx.vin && tx.vin.some((vin: any) => vin.addr === address || vin.address === address));
      
      let amount = 0;
      if (tx.amount !== undefined) {
        amount = Math.abs(parseFloat(tx.amount));
      } else if (tx.value !== undefined) {
        amount = Math.abs(parseFloat(tx.value));
      } else if (tx.valueOut !== undefined) {
        amount = Math.abs(parseFloat(tx.valueOut));
      }
      
      const timestamp = tx.timestamp || tx.time || tx.blocktime || Math.floor(Date.now() / 1000);
      const confirmations = tx.confirmations || tx.confirms || 0;
      const from = tx.from || tx.sender || (tx.vin && tx.vin[0]?.addr);
      const to = tx.to || tx.recipient || (tx.vout && tx.vout[0]?.scriptPubKey?.addresses?.[0]);
      
      return {
        txid: tx.txid || tx.hash || tx.id || '',
        type: isSend ? 'send' : 'receive',
        amount: amount.toFixed(8),
        timestamp,
        confirmations,
        from,
        to,
      };
    }).filter(tx => tx.txid);
  } catch (error) {
    console.error('Failed to parse transaction history response:', error);
    return [];
  }
}

/**
 * Get caller user profile
 */
export function useGetCallerUserProfile() {
  const { actor, isFetching: actorFetching } = useActor();
  const { identity } = useInternetIdentity();

  const query = useQuery<UserProfile | null>({
    queryKey: ['currentUserProfile'],
    queryFn: async () => {
      if (!actor) throw new Error('Actor not available');
      return actor.getCallerUserProfile();
    },
    enabled: !!actor && !actorFetching && !!identity,
    retry: false,
  });

  return {
    ...query,
    isLoading: actorFetching || query.isLoading,
    isFetched: !!actor && query.isFetched,
  };
}

/**
 * Get user profile by principal
 */
export function useGetUserProfile(principal: Principal | null) {
  const { actor, isFetching: actorFetching } = useActor();
  const { identity } = useInternetIdentity();

  return useQuery<UserProfile | null>({
    queryKey: ['userProfile', principal?.toString()],
    queryFn: async () => {
      if (!actor || !principal) throw new Error('Actor or principal not available');
      return actor.getUserProfile(principal);
    },
    enabled: !!actor && !actorFetching && !!identity && !!principal,
    retry: false,
  });
}

/**
 * Save caller user profile
 */
export function useSaveCallerUserProfile() {
  const { actor } = useActor();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (profile: UserProfile) => {
      if (!actor) throw new Error('Actor not available');
      await actor.saveCallerUserProfile(profile);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['currentUserProfile'] });
    },
  });
}

/**
 * Get user wallet data from backend
 */
export function useGetUserWalletData() {
  const { actor, isFetching: actorFetching } = useActor();
  const { identity } = useInternetIdentity();

  return useQuery<UserWalletData | null>({
    queryKey: ['userWalletData'],
    queryFn: async () => {
      if (!actor) throw new Error('Actor not available');
      return actor.getUserWalletData();
    },
    enabled: !!actor && !actorFetching && !!identity,
    retry: false,
  });
}

/**
 * Store user wallet data in backend
 */
export function useStoreUserWalletData() {
  const { actor } = useActor();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: UserWalletData) => {
      if (!actor) throw new Error('Actor not available');
      await actor.storeUserWalletData(data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userWalletData'] });
    },
  });
}

/**
 * Validate Spark address
 */
export function useValidateSparkAddress() {
  const { actor } = useActor();

  return useMutation({
    mutationFn: async (sparkAddress: string) => {
      if (!actor) throw new Error('Actor not available');
      const response = await actor.validateSparkAddress(sparkAddress);
      
      try {
        const data = JSON.parse(response);
        if (data.error) {
          throw new Error(data.error);
        }
        if (data.valid === false || data.isValid === false) {
          throw new Error('Invalid Spark address format');
        }
        return true;
      } catch (parseError) {
        // If response is just "true" or similar
        if (response.toLowerCase().includes('true') || response.toLowerCase().includes('valid')) {
          return true;
        }
        throw new Error('Invalid Spark address');
      }
    },
  });
}

/**
 * Fetch balance for a given address using multi-node connection starting from Campfire
 */
export function useBalance(address: string, addressType: 'transparent' | 'spark' = 'transparent') {
  const { actor, isFetching: isActorFetching } = useActor();
  const { identity } = useInternetIdentity();

  return useQuery<Balance>({
    queryKey: ['balance', address, addressType],
    queryFn: async (): Promise<Balance> => {
      if (!actor || !address) {
        return { balance: '0.00000000', source: 'client-side' };
      }

      try {
        const response = addressType === 'spark' 
          ? await actor.fetchSparkBalance(address)
          : await actor.fetchFiroBalance(address);
        return parseBalanceResponse(response);
      } catch (error) {
        console.error('Failed to fetch balance (multi-node fallback attempted starting from Campfire):', error);
        
        return {
          balance: '0.00000000',
          isLimited: true,
          limitedReason: 'All Firo nodes unreachable. Try again later.',
          source: 'client-side',
        };
      }
    },
    enabled: !!actor && !isActorFetching && !!address && !!identity,
    refetchInterval: 30000,
    staleTime: 10000,
  });
}

/**
 * Fetch transaction history for a given address using multi-node connection starting from Campfire
 */
export function useTransactionHistory(address: string, addressType: 'transparent' | 'spark' = 'transparent') {
  const { actor, isFetching: isActorFetching } = useActor();
  const { identity } = useInternetIdentity();

  return useQuery<Transaction[]>({
    queryKey: ['transactions', address, addressType],
    queryFn: async () => {
      if (!actor || !address) {
        return [];
      }

      try {
        const response = addressType === 'spark'
          ? await actor.fetchSparkTransactionHistory(address)
          : await actor.fetchTransactionHistory(address);
        return parseTransactionHistoryResponse(response, address);
      } catch (error) {
        console.error('Failed to fetch transactions (multi-node fallback attempted starting from Campfire):', error);
        return [];
      }
    },
    enabled: !!actor && !isActorFetching && !!address && !!identity,
    refetchInterval: 30000,
    staleTime: 10000,
  });
}

/**
 * Send a transaction using multi-node connection starting from Campfire
 */
export function useSendTransaction() {
  const { actor } = useActor();
  const queryClient = useQueryClient();
  const { walletData } = useWalletStore();

  return useMutation({
    mutationFn: async (params: SendTransactionParams) => {
      if (!actor || !walletData) {
        throw new Error('Wallet not initialized');
      }

      // Get the private key
      const privateKey = walletData.regularPrivateKey;

      // Sign transaction client-side
      const signedTx = await signTransaction(
        privateKey,
        params.recipient,
        params.amount,
        params.fee
      );

      // Broadcast transaction via backend HTTP outcall with multi-node fallback starting from Campfire
      const response = await actor.broadcastTransaction(signedTx);
      
      try {
        const data = JSON.parse(response);
        
        if (data.error) {
          throw new Error(`Transaction broadcast error: ${data.error}`);
        }
        
        return data.result || data.txid || data.hash || data.id || signedTx;
      } catch (parseError) {
        if (response && response.length > 0) {
          return response;
        }
        throw new Error('Failed to broadcast transaction. All Firo nodes unreachable.');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['balance'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
    },
  });
}

/**
 * Get node connection status
 */
export function useNodeConnectionStatus() {
  const { actor, isFetching: isActorFetching } = useActor();
  const { identity } = useInternetIdentity();

  return useQuery<Array<[string, boolean]>>({
    queryKey: ['nodeConnectionStatus'],
    queryFn: async () => {
      if (!actor) throw new Error('Actor not available');
      return actor.getNodeConnectionStatus();
    },
    enabled: !!actor && !isActorFetching && !!identity,
    refetchInterval: 60000, // Check every minute
    staleTime: 30000,
  });
}

// ============= SOCIAL FEATURES =============

/**
 * Send a message to another user
 */
export function useSendMessage() {
  const { actor } = useActor();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ receiver, content }: { receiver: Principal; content: string }) => {
      if (!actor) throw new Error('Actor not available');
      return actor.sendMessage(receiver, content);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activeChats'] });
      queryClient.invalidateQueries({ queryKey: ['chatHistory'] });
    },
  });
}

/**
 * Get chat history with a specific user
 */
export function useChatHistory(withPrincipal: Principal | null) {
  const { actor, isFetching: actorFetching } = useActor();
  const { identity } = useInternetIdentity();

  return useQuery<ChatMessage[]>({
    queryKey: ['chatHistory', withPrincipal?.toString()],
    queryFn: async () => {
      if (!actor || !withPrincipal) throw new Error('Actor or principal not available');
      return actor.getChatHistory(withPrincipal);
    },
    enabled: !!actor && !actorFetching && !!identity && !!withPrincipal,
    refetchInterval: 5000, // Poll every 5 seconds for new messages
  });
}

/**
 * Get all active chats
 */
export function useActiveChats() {
  const { actor, isFetching: actorFetching } = useActor();
  const { identity } = useInternetIdentity();

  return useQuery<Conversation[]>({
    queryKey: ['activeChats'],
    queryFn: async () => {
      if (!actor) throw new Error('Actor not available');
      return actor.getActiveChats();
    },
    enabled: !!actor && !actorFetching && !!identity,
    refetchInterval: 10000, // Poll every 10 seconds
  });
}

/**
 * Follow a wallet
 */
export function useFollowWallet() {
  const { actor } = useActor();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (walletOwner: Principal) => {
      if (!actor) throw new Error('Actor not available');
      return actor.followWallet(walletOwner);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['following'] });
      queryClient.invalidateQueries({ queryKey: ['followers'] });
    },
  });
}

/**
 * Unfollow a wallet
 */
export function useUnfollowWallet() {
  const { actor } = useActor();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (walletOwner: Principal) => {
      if (!actor) throw new Error('Actor not available');
      return actor.unfollowWallet(walletOwner);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['following'] });
      queryClient.invalidateQueries({ queryKey: ['followers'] });
    },
  });
}

/**
 * Get followers
 */
export function useFollowers() {
  const { actor, isFetching: actorFetching } = useActor();
  const { identity } = useInternetIdentity();

  return useQuery<Principal[]>({
    queryKey: ['followers'],
    queryFn: async () => {
      if (!actor) throw new Error('Actor not available');
      return actor.getFollowers();
    },
    enabled: !!actor && !actorFetching && !!identity,
  });
}

/**
 * Get following
 */
export function useFollowing() {
  const { actor, isFetching: actorFetching } = useActor();
  const { identity } = useInternetIdentity();

  return useQuery<Principal[]>({
    queryKey: ['following'],
    queryFn: async () => {
      if (!actor) throw new Error('Actor not available');
      return actor.getFollowing();
    },
    enabled: !!actor && !actorFetching && !!identity,
  });
}

/**
 * Join wallet membership
 */
export function useJoinWalletMembership() {
  const { actor } = useActor();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (walletAddress: string) => {
      if (!actor) throw new Error('Actor not available');
      return actor.joinWalletMembership(walletAddress);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userMemberships'] });
      queryClient.invalidateQueries({ queryKey: ['walletMembers'] });
    },
  });
}

/**
 * Leave wallet membership
 */
export function useLeaveWalletMembership() {
  const { actor } = useActor();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (walletAddress: string) => {
      if (!actor) throw new Error('Actor not available');
      return actor.leaveWalletMembership(walletAddress);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userMemberships'] });
      queryClient.invalidateQueries({ queryKey: ['walletMembers'] });
    },
  });
}

/**
 * Get user memberships
 */
export function useUserMemberships() {
  const { actor, isFetching: actorFetching } = useActor();
  const { identity } = useInternetIdentity();

  return useQuery<string[]>({
    queryKey: ['userMemberships'],
    queryFn: async () => {
      if (!actor) throw new Error('Actor not available');
      return actor.getUserMemberships();
    },
    enabled: !!actor && !actorFetching && !!identity,
  });
}

/**
 * Get wallet members
 */
export function useWalletMembers(walletAddress: string | null) {
  const { actor, isFetching: actorFetching } = useActor();
  const { identity } = useInternetIdentity();

  return useQuery<Principal[]>({
    queryKey: ['walletMembers', walletAddress],
    queryFn: async () => {
      if (!actor || !walletAddress) throw new Error('Actor or wallet address not available');
      return actor.getWalletMembers(walletAddress);
    },
    enabled: !!actor && !actorFetching && !!identity && !!walletAddress,
  });
}
