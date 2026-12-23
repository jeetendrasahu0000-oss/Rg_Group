import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import useLocation from "../hooks/useLocation";
import { reverseGeocode } from "../services/locationService";

const LocationContext = createContext(null);
const STORAGE_KEY = "rg_location_v1";

const load = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
};

export const LocationProvider = ({ children }) => {
  const geo = useLocation();

  const [place, setPlace] = useState(load);
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState(null);
  const reqId = useRef(0);

  const savePlace = (p) => {
    setPlace(p);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
    } catch {
      /* storage full / blocked: ignore */
    }
  };

  // Page khulte hi detect karo, par jo colony user ne khud chuni hai use na badlo
  useEffect(() => {
    if (load()?.source !== "manual") geo.detect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // GPS coordinates mil gaye -> colony ka naam nikalo
  useEffect(() => {
    if (!geo.coords) return;

    const id = ++reqId.current;
    const ctrl = new AbortController();

    (async () => {
      try {
        setResolving(true);
        setResolveError(null);

        const result = await reverseGeocode(
          geo.coords.latitude,
          geo.coords.longitude,
          { signal: ctrl.signal }
        );

        if (id === reqId.current) {
          savePlace({
            ...result,
            source: "gps",
            accuracy: Math.round(geo.coords.accuracy),
          });
        }
      } catch (e) {
        if (e.name !== "AbortError" && id === reqId.current) {
          setResolveError(e.message);
        }
      } finally {
        if (id === reqId.current) setResolving(false);
      }
    })();

    return () => ctrl.abort();
  }, [geo.coords]);

  // User ne search karke khud colony chuni
  const selectPlace = (p) => {
    reqId.current += 1; // pending GPS result ko ignore karo
    geo.cancel();
    setResolving(false);
    setResolveError(null);
    savePlace({ ...p, source: "manual" });
  };

  const status = geo.loading
    ? "locating"
    : resolving
    ? "resolving"
    : place
    ? "ready"
    : geo.error || resolveError
    ? "error"
    : "idle";

  const value = {
    // naya
    place,
    status,
    accuracy: geo.loading ? geo.accuracy : place?.accuracy ?? null,
    selectPlace,

    // purane code ke saath compatible
    location: geo.coords,
    address: place,
    loading: geo.loading || resolving,
    error: geo.error || resolveError,
    detectLocation: geo.detect,
  };

  return (
    <LocationContext.Provider value={value}>{children}</LocationContext.Provider>
  );
};

export const useLocationContext = () => {
  const context = useContext(LocationContext);
  if (!context) {
    throw new Error("useLocationContext must be used inside LocationProvider");
  }
  return context;
};