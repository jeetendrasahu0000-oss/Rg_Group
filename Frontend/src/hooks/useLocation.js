import { useState, useEffect, useCallback, useRef } from "react";

const GOOD_ACCURACY = 40; // meters: itna sahi mil gaya to ruk jao
const MAX_WAIT = 12000; // ms: itna wait karke jo best mila wahi lo

/*
  Pehla GPS fix aksar kam sahi hota hai (Wi-Fi / tower se).
  Isliye watchPosition se kuch seconds tak sunte hain aur
  sabse kam "accuracy" (matlab sabse sahi) wala point lete hain.
*/
const useLocation = () => {
  const [coords, setCoords] = useState(null);
  const [accuracy, setAccuracy] = useState(null); // live accuracy (meters)
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const watchId = useRef(null);
  const timer = useRef(null);

  const stop = useCallback(() => {
    if (watchId.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId.current);
    }
    watchId.current = null;
    clearTimeout(timer.current);
  }, []);

  const cancel = useCallback(() => {
    stop();
    setLoading(false);
  }, [stop]);

  const detect = useCallback(() => {
    if (!navigator.geolocation) {
      setError("Your browser does not support location detection.");
      return;
    }

    stop();
    setLoading(true);
    setError(null);
    setAccuracy(null);

    let best = null;
    let done = false;

    const finish = (message) => {
      if (done) return;
      done = true;
      stop();
      if (best) setCoords({ ...best });
      else setError(message || "Unable to detect your location.");
      setLoading(false);
    };

    watchId.current = navigator.geolocation.watchPosition(
      ({ coords: c }) => {
        if (!best || c.accuracy < best.accuracy) {
          best = {
            latitude: c.latitude,
            longitude: c.longitude,
            accuracy: c.accuracy,
          };
        }
        setAccuracy(Math.round(best.accuracy));
        if (best.accuracy <= GOOD_ACCURACY) finish();
      },
      (e) => {
        const messages = {
          1: "Location permission denied. Browser settings me allow karo.",
          2: "Location information unavailable.",
          3: "Location request timed out.",
        };
        finish(messages[e.code]);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );

    timer.current = setTimeout(() => finish("Location request timed out."), MAX_WAIT);
  }, [stop]);

  useEffect(() => stop, [stop]);

  return { coords, accuracy, loading, error, detect, cancel };
};

export default useLocation;