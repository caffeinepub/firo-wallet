import type { Principal } from "@icp-sdk/core/principal";
export interface Some<T> {
    __kind__: "Some";
    value: T;
}
export interface None {
    __kind__: "None";
}
export type Option<T> = Some<T> | None;
export interface http_header {
    value: string;
    name: string;
}
export interface UserProfile {
    name: string;
    avatarUrl?: string;
}
export interface TransformationOutput {
    status: bigint;
    body: Uint8Array;
    headers: Array<http_header>;
}
export interface UserWalletData {
    addressLabel: string;
    settings: Array<[string, string]>;
    addresses: Array<string>;
    addressType: string;
}
export interface TransformationInput {
    context: Uint8Array;
    response: http_request_result;
}
export interface ChatMessage {
    content: string;
    sender: Principal;
    timestamp: bigint;
    receiver: Principal;
}
export interface Conversation {
    participants: Array<Principal>;
    messages: Array<ChatMessage>;
    lastUpdated: bigint;
}
export interface http_request_result {
    status: bigint;
    body: Uint8Array;
    headers: Array<http_header>;
}
export enum UserRole {
    admin = "admin",
    user = "user",
    guest = "guest"
}
export interface backendInterface {
    assignCallerUserRole(user: Principal, role: UserRole): Promise<void>;
    broadcastTransaction(signedTx: string): Promise<string>;
    deleteUserWalletData(): Promise<void>;
    fetchFiroBalance(address: string): Promise<string>;
    fetchSparkBalance(sparkAddress: string): Promise<string>;
    fetchSparkTransactionHistory(sparkAddress: string): Promise<string>;
    fetchTransactionHistory(address: string): Promise<string>;
    followWallet(walletOwner: Principal): Promise<boolean>;
    getActiveChats(): Promise<Array<Conversation>>;
    getAllSettings(): Promise<Array<[string, string]>>;
    getCallerUserProfile(): Promise<UserProfile | null>;
    getCallerUserRole(): Promise<UserRole>;
    getChatHistory(withPrincipal: Principal): Promise<Array<ChatMessage>>;
    getFollowers(): Promise<Array<Principal>>;
    getFollowing(): Promise<Array<Principal>>;
    getNodeConnectionStatus(): Promise<Array<[string, boolean]>>;
    getUserMemberships(): Promise<Array<string>>;
    getUserProfile(user: Principal): Promise<UserProfile | null>;
    getUserSetting(key: string): Promise<string | null>;
    getUserWalletData(): Promise<UserWalletData | null>;
    getWalletMembers(walletAddress: string): Promise<Array<Principal>>;
    initializeAccessControl(): Promise<void>;
    isCallerAdmin(): Promise<boolean>;
    joinWalletMembership(walletAddress: string): Promise<boolean>;
    leaveWalletMembership(walletAddress: string): Promise<boolean>;
    saveCallerUserProfile(profile: UserProfile): Promise<void>;
    sendMessage(receiver: Principal, content: string): Promise<boolean>;
    setUserSetting(key: string, value: string): Promise<void>;
    storeUserWalletData(walletData: UserWalletData): Promise<void>;
    transform(input: TransformationInput): Promise<TransformationOutput>;
    unfollowWallet(walletOwner: Principal): Promise<boolean>;
    validateFiroAddress(address: string): Promise<string>;
    validateSparkAddress(sparkAddress: string): Promise<string>;
}
