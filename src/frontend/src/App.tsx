import { Component, ErrorInfo, ReactNode } from 'react';
import { ThemeProvider } from 'next-themes';
import { Toaster } from '@/components/ui/sonner';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { WalletDashboard } from '@/components/WalletDashboard';
import { WalletSetup } from '@/components/WalletSetup';
import { ProfileSetup } from '@/components/ProfileSetup';
import { useWalletStore } from '@/lib/walletStore';
import { useInternetIdentity } from '@/hooks/useInternetIdentity';
import { useGetCallerUserProfile } from '@/hooks/useQueries';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

// Error Boundary Component
interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Log error to console for debugging
    console.error('Application Error:', error);
    console.error('Error Info:', errorInfo);
    console.error('Component Stack:', errorInfo.componentStack);
    
    this.setState({
      error,
      errorInfo,
    });
  }

  handleReset = () => {
    // Clear error state
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
    });
    
    // Reload the page to reset the app
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
          <div className="flex min-h-screen flex-col bg-gradient-to-br from-background via-background to-accent/5">
            <Header />
            <main className="flex-1 flex items-center justify-center p-4">
              <div className="max-w-2xl w-full space-y-6">
                <Alert variant="destructive" className="border-2">
                  <AlertCircle className="h-5 w-5" />
                  <AlertTitle className="text-lg font-semibold">Application Error</AlertTitle>
                  <AlertDescription className="mt-2 space-y-2">
                    <p>
                      An unexpected error occurred while loading the application. 
                      This might be due to corrupted local storage data or a browser compatibility issue.
                    </p>
                    {this.state.error && (
                      <details className="mt-4 p-3 bg-destructive/10 rounded-md text-xs">
                        <summary className="cursor-pointer font-semibold mb-2">
                          Error Details (for debugging)
                        </summary>
                        <pre className="whitespace-pre-wrap break-words">
                          {this.state.error.toString()}
                          {this.state.errorInfo?.componentStack}
                        </pre>
                      </details>
                    )}
                  </AlertDescription>
                </Alert>
                
                <div className="flex flex-col sm:flex-row gap-3">
                  <Button onClick={this.handleReset} className="flex-1 gap-2">
                    <RefreshCw className="h-4 w-4" />
                    Reload Application
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={() => {
                      localStorage.clear();
                      window.location.reload();
                    }}
                    className="flex-1"
                  >
                    Clear Data & Reload
                  </Button>
                </div>
                
                <Alert>
                  <AlertDescription className="text-sm">
                    <strong>Note:</strong> If the error persists after reloading, try clearing your browser's 
                    local storage data for this site. Your wallet keys are encrypted and stored locally, 
                    so clearing data will require you to recreate your wallet.
                  </AlertDescription>
                </Alert>
              </div>
            </main>
            <Footer />
          </div>
        </ThemeProvider>
      );
    }

    return this.props.children;
  }
}

// Loading Screen Component
function LoadingScreen({ message = 'Loading...', subMessage }: { message?: string; subMessage?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-background to-accent/5">
      <div className="text-center space-y-4 max-w-md px-4">
        <div className="h-16 w-16 mx-auto animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <div className="space-y-2">
          <p className="text-lg font-medium text-foreground">{message}</p>
          {subMessage && (
            <p className="text-sm text-muted-foreground">{subMessage}</p>
          )}
        </div>
      </div>
    </div>
  );
}

// Main App Component
function AppContent() {
  const { isWalletInitialized, getAllWallets } = useWalletStore();
  const { identity, isInitializing } = useInternetIdentity();
  const { data: userProfile, isLoading: profileLoading, isFetched, error: profileError } = useGetCallerUserProfile();

  const isAuthenticated = !!identity;
  const allWallets = getAllWallets();
  const hasWallets = allWallets.length > 0;

  // Log initialization state for debugging
  console.log('App State:', {
    isAuthenticated,
    isInitializing,
    isWalletInitialized,
    hasWallets,
    walletsCount: allWallets.length,
    profileLoading,
    isFetched,
    hasProfile: !!userProfile,
    profileError: profileError?.message,
  });

  // Show loading state while initializing Internet Identity
  if (isInitializing) {
    return (
      <LoadingScreen 
        message="Initializing..." 
        subMessage="Checking your authentication status"
      />
    );
  }

  // Show loading state while fetching profile (only if authenticated)
  if (isAuthenticated && profileLoading && !isFetched) {
    return (
      <LoadingScreen 
        message="Loading your profile..." 
        subMessage="Fetching your account information"
      />
    );
  }

  // Handle profile error
  if (isAuthenticated && profileError && isFetched) {
    console.error('Profile fetch error:', profileError);
    // Continue to show profile setup if profile doesn't exist
  }

  // Determine which screen to show
  const showProfileSetup = isAuthenticated && isFetched && userProfile === null;
  const showWalletDashboard = isAuthenticated && userProfile !== null && isWalletInitialized && hasWallets;
  const showWalletSetup = !showProfileSetup && !showWalletDashboard;

  console.log('Rendering:', {
    showProfileSetup,
    showWalletDashboard,
    showWalletSetup,
  });

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-background via-background to-accent/5">
      <Header />
      <main className="flex-1">
        {showProfileSetup ? (
          <ProfileSetup />
        ) : showWalletDashboard ? (
          <WalletDashboard />
        ) : (
          <WalletSetup />
        )}
      </main>
      <Footer />
      <Toaster />
    </div>
  );
}

// Root App with Error Boundary
export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
        <AppContent />
      </ThemeProvider>
    </ErrorBoundary>
  );
}
