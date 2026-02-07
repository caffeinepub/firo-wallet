/**
 * Multi-node connection manager with auto-fallback and caching
 * Manages connections to Campfire API and explorer.firo.org
 * Priority order:
 * 1. Campfire API (priority 1) - primary for address, balance, and transaction operations
 * 2. explorer.firo.org (priority 2) - fallback read-only node
 */

export interface FiroNode {
  url: string;
  name: string;
  type: 'campfire' | 'explorer';
  priority: number;
}

export const FIRO_NODES: FiroNode[] = [
  {
    url: 'https://campfire.firo.org/api/v1',
    name: 'Campfire API',
    type: 'campfire',
    priority: 1, // Primary for full operations
  },
  {
    url: 'https://explorer.firo.org/api',
    name: 'explorer.firo.org',
    type: 'explorer',
    priority: 2, // Fallback read-only node
  },
];

const CACHE_KEY = 'firo-last-successful-node';
const CACHE_EXPIRY_KEY = 'firo-node-cache-expiry';
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

export interface NodeConnectionResult {
  success: boolean;
  node: FiroNode | null;
  error?: string;
  allNodesFailed?: boolean;
}

/**
 * Get cached successful node from localStorage
 */
export function getCachedNode(): FiroNode | null {
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    const expiry = localStorage.getItem(CACHE_EXPIRY_KEY);
    
    if (!cached || !expiry) return null;
    
    const expiryTime = parseInt(expiry, 10);
    if (Date.now() > expiryTime) {
      // Cache expired
      localStorage.removeItem(CACHE_KEY);
      localStorage.removeItem(CACHE_EXPIRY_KEY);
      return null;
    }
    
    const nodeUrl = cached;
    return FIRO_NODES.find(n => n.url === nodeUrl) || null;
  } catch (error) {
    console.error('Failed to get cached node:', error);
    return null;
  }
}

/**
 * Cache successful node in localStorage
 */
export function cacheSuccessfulNode(node: FiroNode): void {
  try {
    localStorage.setItem(CACHE_KEY, node.url);
    localStorage.setItem(CACHE_EXPIRY_KEY, (Date.now() + CACHE_DURATION).toString());
    console.log(`Cached successful node: ${node.name}`);
  } catch (error) {
    console.error('Failed to cache node:', error);
  }
}

/**
 * Clear cached node
 */
export function clearCachedNode(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
    localStorage.removeItem(CACHE_EXPIRY_KEY);
  } catch (error) {
    console.error('Failed to clear cached node:', error);
  }
}

/**
 * Get ordered list of nodes to try for general operations
 * Campfire first, then explorer
 */
export function getNodeConnectionOrder(): FiroNode[] {
  const cachedNode = getCachedNode();
  
  if (cachedNode) {
    // Put cached node first, then others by priority
    const otherNodes = FIRO_NODES.filter(n => n.url !== cachedNode.url)
      .sort((a, b) => a.priority - b.priority);
    return [cachedNode, ...otherNodes];
  }
  
  // No cache, use priority order
  return [...FIRO_NODES].sort((a, b) => a.priority - b.priority);
}

/**
 * Get node status display name
 */
export function getNodeDisplayName(node: FiroNode): string {
  return node.name;
}

/**
 * Check if all nodes failed
 */
export function checkAllNodesFailed(errors: string[]): boolean {
  return errors.length >= FIRO_NODES.length;
}

/**
 * Get user-friendly error message when all nodes fail
 */
export function getAllNodesFailedMessage(): string {
  return 'All Firo nodes unreachable (Campfire and explorer). Please check your internet connection and try again later.';
}
