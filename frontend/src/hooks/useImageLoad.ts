import * as React from "react";

interface UseImageLoadResult {
  image: HTMLImageElement | undefined;
  status: "idle" | "loading" | "loaded" | "failed";
  error: Error | null;
}

export function useImageLoad(src: string): UseImageLoadResult {
  const [result, setResult] = React.useState<UseImageLoadResult>({
    image: undefined,
    status: src ? "loading" : "idle",
    error: null,
  });

  React.useEffect(() => {
    if (!src) {
      setResult({ image: undefined, status: "idle", error: null });
      return;
    }

    setResult({ image: undefined, status: "loading", error: null });

    const img = new Image();
    let cancelled = false;

    const handleLoad = () => {
      if (cancelled) return;
      setResult({ image: img, status: "loaded", error: null });
    };

    const handleError = () => {
      if (cancelled) return;
      setResult({
        image: undefined,
        status: "failed",
        error: new Error(`Failed to load image: ${src}`),
      });
    };

    img.addEventListener("load", handleLoad);
    img.addEventListener("error", handleError);
    img.src = src;

    // If the image is already cached, the load event might have already fired.
    if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      handleLoad();
    }

    return () => {
      cancelled = true;
      img.removeEventListener("load", handleLoad);
      img.removeEventListener("error", handleError);
      img.src = "";
    };
  }, [src]);

  return result;
}
