import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface WalletData {
  regularAddress: string;
  regularPrivateKey: string;
  sparkAddress?: string;
  addressType?: 'transparent' | 'spark';
}

interface WalletMetadata {
  id: string;
  label: string;
  createdAt: number;
  encryptedData: string;
  addressType: 'transparent' | 'spark';
}

interface EncryptedWalletStore {
  wallets: WalletMetadata[];
  activeWalletId: string | null;
  principal: string | null;
}

interface WalletStore {
  isWalletInitialized: boolean;
  walletData: WalletData | null;
  encryptedStore: EncryptedWalletStore;
  
  // Multi-wallet management
  addWallet: (id: string, label: string, data: WalletData, encryptedData: string, principal: string, addressType: 'transparent' | 'spark') => void;
  switchWallet: (walletId: string) => void;
  getActiveWallet: () => WalletMetadata | null;
  getAllWallets: () => WalletMetadata[];
  updateWalletLabel: (walletId: string, newLabel: string) => void;
  deleteWallet: (walletId: string) => void;
  
  // Legacy methods (for backward compatibility)
  initializeWallet: (data: WalletData, encryptedData: string, principal: string) => void;
  getCurrentAddress: () => string;
  getCurrentPrivateKey: () => string;
  clearWallet: () => void;
  loadDecryptedWallet: (walletId: string, data: WalletData) => void;
  
  // New methods for Spark support
  getActiveAddressType: () => 'transparent' | 'spark';
  getSparkAddress: () => string;
}

export const useWalletStore = create<WalletStore>()(
  persist(
    (set, get) => ({
      isWalletInitialized: false,
      walletData: null,
      encryptedStore: {
        wallets: [],
        activeWalletId: null,
        principal: null,
      },
      
      addWallet: (id: string, label: string, data: WalletData, encryptedData: string, principal: string, addressType: 'transparent' | 'spark' = 'transparent') => {
        const newWallet: WalletMetadata = {
          id,
          label,
          createdAt: Date.now(),
          encryptedData,
          addressType,
        };
        
        set((state) => ({
          isWalletInitialized: true,
          walletData: data,
          encryptedStore: {
            wallets: [...state.encryptedStore.wallets, newWallet],
            activeWalletId: id,
            principal,
          },
        }));
      },
      
      switchWallet: (walletId: string) => {
        set((state) => ({
          encryptedStore: {
            ...state.encryptedStore,
            activeWalletId: walletId,
          },
          walletData: null,
        }));
      },
      
      getActiveWallet: () => {
        const { encryptedStore } = get();
        if (!encryptedStore.activeWalletId) return null;
        return encryptedStore.wallets.find(w => w.id === encryptedStore.activeWalletId) || null;
      },
      
      getAllWallets: () => {
        return get().encryptedStore.wallets;
      },
      
      updateWalletLabel: (walletId: string, newLabel: string) => {
        set((state) => ({
          encryptedStore: {
            ...state.encryptedStore,
            wallets: state.encryptedStore.wallets.map(w =>
              w.id === walletId ? { ...w, label: newLabel } : w
            ),
          },
        }));
      },
      
      deleteWallet: (walletId: string) => {
        set((state) => {
          const newWallets = state.encryptedStore.wallets.filter(w => w.id !== walletId);
          const newActiveId = state.encryptedStore.activeWalletId === walletId
            ? (newWallets.length > 0 ? newWallets[0].id : null)
            : state.encryptedStore.activeWalletId;
          
          return {
            encryptedStore: {
              ...state.encryptedStore,
              wallets: newWallets,
              activeWalletId: newActiveId,
            },
            walletData: state.encryptedStore.activeWalletId === walletId ? null : state.walletData,
            isWalletInitialized: newWallets.length > 0,
          };
        });
      },
      
      initializeWallet: (data: WalletData, encryptedData: string, principal: string) => {
        const id = `wallet-${Date.now()}`;
        const label = 'Wallet 1';
        const addressType = data.addressType || 'transparent';
        get().addWallet(id, label, data, encryptedData, principal, addressType);
      },
      
      loadDecryptedWallet: (walletId: string, data: WalletData) => {
        set((state) => ({
          isWalletInitialized: true,
          walletData: data,
          encryptedStore: {
            ...state.encryptedStore,
            activeWalletId: walletId,
          },
        }));
      },
      
      getCurrentAddress: () => {
        const { walletData } = get();
        const activeWallet = get().getActiveWallet();
        if (!walletData) return '';
        
        if (activeWallet?.addressType === 'spark' && walletData.sparkAddress) {
          return walletData.sparkAddress;
        }
        return walletData.regularAddress;
      },
      
      getCurrentPrivateKey: () => {
        const { walletData } = get();
        const activeWallet = get().getActiveWallet();
        if (!walletData) return '';
        
        // Spark wallets don't expose private keys in this MVP
        if (activeWallet?.addressType === 'spark') {
          return '';
        }
        return walletData.regularPrivateKey;
      },
      
      getActiveAddressType: () => {
        const activeWallet = get().getActiveWallet();
        return activeWallet?.addressType || 'transparent';
      },
      
      getSparkAddress: () => {
        const { walletData } = get();
        if (!walletData || !walletData.sparkAddress) return '';
        return walletData.sparkAddress;
      },
      
      clearWallet: () => {
        set({
          isWalletInitialized: false,
          walletData: null,
          encryptedStore: {
            wallets: [],
            activeWalletId: null,
            principal: null,
          },
        });
      },
    }),
    {
      name: 'firo-wallet-storage',
      partialize: (state) => ({
        isWalletInitialized: state.isWalletInitialized,
        encryptedStore: state.encryptedStore,
      }),
    }
  )
);
