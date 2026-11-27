import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Map as LeafletMap, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";

type MapPickerProps = {
  latitude: number;
  longitude: number;
  onSelect: (latitude: number, longitude: number, place?: { name: string; address: string }) => void;
  onClose: () => void;
};

type PlaceResult = { lat: string; lon: string; name?: string; display_name: string; address?: Record<string, string> };

const fallbackLocation = { latitude: -5.1477, longitude: 119.4327 };
const tileUrl = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
let lastLookupAt = 0;

async function reverseLookup(latitude: number, longitude: number) {
  await waitForLookupSlot();
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.search = new URLSearchParams({
    format: "jsonv2",
    lat: latitude.toFixed(6),
    lon: longitude.toFixed(6),
    zoom: "18",
    addressdetails: "1",
    "accept-language": "id",
  }).toString();
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error("Alamat belum ditemukan");
  const result = (await response.json()) as { name?: string; display_name?: string; address?: Record<string, string> };
  if (!result.display_name) throw new Error("Alamat belum tersedia pada peta");
  const parts = result.address || {};
  const name = result.name || parts.amenity || parts.building || parts.road || parts.neighbourhood || parts.suburb || parts.village || parts.town || parts.city || "Lokasi terpilih";
  return { name, address: result.display_name };
}

async function waitForLookupSlot() {
  const wait = Math.max(0, 1100 - (Date.now() - lastLookupAt));
  if (wait) await new Promise((resolve) => window.setTimeout(resolve, wait));
  lastLookupAt = Date.now();
}

async function searchPlaces(query: string): Promise<PlaceResult[]> {
  await waitForLookupSlot();
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.search = new URLSearchParams({
    q: query,
    format: "jsonv2",
    limit: "5",
    addressdetails: "1",
    countrycodes: "id",
    "accept-language": "id",
  }).toString();
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error("Pencarian lokasi belum berhasil");
  return (await response.json()) as PlaceResult[];
}

export default function MapPicker({ latitude, longitude, onSelect, onClose }: MapPickerProps) {
  const mapElement = useRef<HTMLDivElement>(null);
  const dialogElement = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const initialPoint = useRef({ latitude, longitude });
  const onSelectRef = useRef(onSelect);
  const onCloseRef = useRef(onClose);
  const [mapError, setMapError] = useState(false);
  const [point, setPoint] = useState({ latitude, longitude });
  const [place, setPlace] = useState<{ name: string; address: string } | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<PlaceResult[]>([]);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchMessage, setSearchMessage] = useState("");

  useEffect(() => {
    onSelectRef.current = onSelect;
    onCloseRef.current = onClose;
  }, [onSelect, onClose]);

  useEffect(() => {
    const container = mapElement.current;
    if (!container) return;

    let disposed = false;
    let map: LeafletMap | null = null;
    let marker: Marker | null = null;

    const loadMap = async () => {
      try {
        const L = await import("leaflet");
        if (disposed) return;

        const start = initialPoint.current;
        const validStart =
          Number.isFinite(start.latitude) &&
          Number.isFinite(start.longitude) &&
          Math.abs(start.latitude) <= 90 &&
          Math.abs(start.longitude) <= 180;
        const point = validStart ? start : fallbackLocation;

        map = L.map(container).setView([point.latitude, point.longitude], 16);
        mapRef.current = map;
        L.tileLayer(tileUrl, {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
        }).addTo(map);

        marker = L.marker([point.latitude, point.longitude], {
          draggable: true,
          icon: L.divIcon({
            className: "map-picker-marker",
            html: "<span></span>",
            iconSize: [28, 28],
            iconAnchor: [14, 14],
          }),
        }).addTo(map);
        markerRef.current = marker;

        const selectPoint = (next: { lat: number; lng: number }) => {
          marker?.setLatLng(next);
          setPoint({ latitude: next.lat, longitude: next.lng });
          setPlace(null);
          setLookupError("");
        };

        map.on("click", (event) => selectPoint(event.latlng));
        marker.on("dragend", () => {
          const next = marker?.getLatLng();
          if (next) selectPoint(next);
        });

        requestAnimationFrame(() => map?.invalidateSize());
      } catch {
        if (!disposed) setMapError(true);
      }
    };

    void loadMap();
    return () => {
      disposed = true;
      map?.remove();
      mapRef.current = null;
      markerRef.current = null;
      map = null;
      marker = null;
    };
  }, []);

  async function confirmPoint(withAddress: boolean) {
    if (!withAddress) {
      onSelectRef.current(point.latitude, point.longitude);
      onCloseRef.current();
      return;
    }
    setLookupBusy(true);
    setLookupError("");
    try {
      const found = place || await reverseLookup(point.latitude, point.longitude);
      onSelectRef.current(point.latitude, point.longitude, found);
      onCloseRef.current();
    } catch {
      setLookupError("Nama tempat/alamat belum ditemukan. Titik koordinat tetap bisa digunakan.");
    } finally {
      setLookupBusy(false);
    }
  }

  async function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = query.trim();
    if (term.length < 3) {
      setSearchMessage("Ketik minimal 3 karakter untuk mencari lokasi.");
      return;
    }
    setSearchBusy(true);
    setSearchMessage("");
    setSearchResults([]);
    try {
      const results = await searchPlaces(term);
      setSearchResults(results);
      setSearchMessage(results.length ? "Pilih hasil untuk melihat titiknya di peta." : "Lokasi tidak ditemukan. Coba nama atau alamat yang lebih lengkap.");
    } catch {
      setSearchMessage("Pencarian sedang tidak tersedia. Coba lagi atau pilih titik langsung pada peta.");
    } finally {
      setSearchBusy(false);
    }
  }

  function chooseResult(result: PlaceResult) {
    const next = { latitude: Number(result.lat), longitude: Number(result.lon) };
    if (!Number.isFinite(next.latitude) || !Number.isFinite(next.longitude)) return;
    setPoint(next);
    setPlace({ name: result.name || result.address?.amenity || result.address?.building || result.address?.road || result.display_name.split(",")[0], address: result.display_name });
    setLookupError("");
    markerRef.current?.setLatLng([next.latitude, next.longitude]);
    mapRef.current?.setView([next.latitude, next.longitude], 17);
  }

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButton.current?.focus();

    const handleDialogKeys = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const dialog = dialogElement.current;
      if (!dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'),
      ).filter((element) => element.offsetParent !== null);
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleDialogKeys);
    return () => {
      window.removeEventListener("keydown", handleDialogKeys);
      previousFocus?.focus();
    };
  }, []);

  return (
    <div className="map-picker-backdrop">
      <section ref={dialogElement} tabIndex={-1} className="map-picker-dialog" role="dialog" aria-modal="true" aria-labelledby="map-picker-title" aria-describedby="map-picker-description">
        <header className="map-picker-header">
          <div>
            <h2 id="map-picker-title">Pilih titik lokasi</h2>
            <p id="map-picker-description" className="muted">Pilih titik seperti di peta, lalu gunakan untuk mencari nama tempat dan alamat.</p>
          </div>
          <button ref={closeButton} type="button" className="button secondary" onClick={onClose} aria-label="Tutup peta">
            Tutup
          </button>
        </header>

        <form className="map-picker-search" onSubmit={(event) => void submitSearch(event)}>
          <label htmlFor="map-place-search">Cari nama tempat atau alamat</label>
          <div className="map-picker-search-row">
            <input id="map-place-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Contoh: Kantor Wali Kota Makassar" autoComplete="off" />
            <button type="submit" className="button secondary" disabled={searchBusy}>{searchBusy ? "Mencari…" : "Cari"}</button>
          </div>
          <span className="map-picker-attribution">Pencarian dikirim hanya setelah tombol Cari ditekan; jangan masukkan data pribadi.</span>
          {searchMessage && <span className="map-picker-search-message" role="status">{searchMessage}</span>}
          {searchResults.length > 0 && <ul className="map-picker-results">{searchResults.map((result) => <li key={`${result.lat},${result.lon},${result.display_name}`}><button type="button" onClick={() => chooseResult(result)}><strong>{result.name || result.display_name.split(",")[0]}</strong><span>{result.display_name}</span></button></li>)}</ul>}
        </form>

        {mapError && (
          <div className="notice error" role="alert">
            Peta tidak dapat dimuat. Latitude dan longitude tetap bisa diisi manual.
          </div>
        )}

        <div ref={mapElement} className="map-picker-map" aria-label="Peta OpenStreetMap" />

        <footer className="map-picker-footer">
          <div className="map-picker-result">
            <span className="map-picker-coordinates">{point.latitude.toFixed(6)}, {point.longitude.toFixed(6)}</span>
            {place && <><strong>{place.name}</strong><span>{place.address}</span></>}
            {lookupError && <span className="notice error" role="alert">{lookupError}</span>}
            <span className="map-picker-attribution">Alamat dari OpenStreetMap · bisa perlu dikoreksi manual</span>
          </div>
          <div className="map-picker-actions">
            {lookupError && <button type="button" className="button secondary" onClick={() => void confirmPoint(false)}>Gunakan koordinat saja</button>}
            <button type="button" className="button primary" disabled={lookupBusy} onClick={() => void confirmPoint(true)}>
              {lookupBusy ? "Mencari alamat…" : "Gunakan titik & alamat"}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
