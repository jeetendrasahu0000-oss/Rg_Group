import React from "react";

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || "Unexpected rendering error.",
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error("[ErrorBoundary]", error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 text-center bg-gradient-to-b from-[#fff5f3] via-[#fdeee6] to-[#fffdf8]">
          <div className="max-w-md w-full rounded-3xl bg-white/90 backdrop-blur-xl border border-[#790d16]/15 shadow-xl p-8">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#790d16]/10 text-[#790d16] text-2xl">
              !
            </div>
            <h1 className="text-2xl text-[#790d16] mb-2">
              Something went wrong
            </h1>
            <p className="text-sm text-[#33221c]/75 mb-6">
              We hit an unexpected issue while loading RG Biryani King. Please
              reload to continue ordering.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="rounded-full bg-[#790d16] px-6 py-2.5 text-sm text-[#fffdf8] transition hover:bg-[#5a0a11]"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
