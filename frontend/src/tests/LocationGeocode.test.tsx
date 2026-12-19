import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ReportForm } from '../components/report/ReportForm';
import type { ReverseGeocodeResponse } from '../types/jurisdiction';

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function makeGeoPosition(latitude: number, longitude: number): GeolocationPosition {
  return {
    coords: {
      latitude,
      longitude,
      accuracy: 10,
      altitude: null,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
    } as GeolocationCoordinates,
    timestamp: Date.now(),
  } as GeolocationPosition;
}

const delhiGeoResponse: ReverseGeocodeResponse = {
  in_india: true,
  state_code: 'DL',
  state_name: 'Delhi',
  city: 'Delhi',
  locality: 'Bhalswa Dairy, North West Delhi',
  attribution: '© OpenStreetMap contributors',
};

const gujaratGeoResponse: ReverseGeocodeResponse = {
  in_india: true,
  state_code: 'GJ',
  state_name: 'Gujarat',
  city: 'Ahmedabad',
  locality: 'Navrangpura',
  attribution: '© OpenStreetMap contributors',
};

describe('ReportForm GPS reverse geocoding (FE-9)', () => {
  const mockOnSuccess = vi.fn();
  const mockOnNavigateToDashboard = vi.fn();
  let originalGeolocationDescriptor: PropertyDescriptor | undefined;
  let mockGetCurrentPosition: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    originalGeolocationDescriptor = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
    mockGetCurrentPosition = vi.fn((success: PositionCallback) => {
      success(makeGeoPosition(28.74951, 77.15923));
    });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: mockGetCurrentPosition,
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalGeolocationDescriptor) {
      Object.defineProperty(navigator, 'geolocation', originalGeolocationDescriptor);
    } else {
      delete (navigator as { geolocation?: Geolocation }).geolocation;
    }
  });

  function mockFetchWithGeo(
    geoHandler: (url: string, init?: RequestInit) => Promise<Response>
  ) {
    return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/jurisdictions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            states: [{ code: 'DL', name: 'Delhi', cities: [] }],
          }),
        } as Response;
      }
      if (url.includes('/geo/reverse')) {
        return geoHandler(url, init);
      }
      throw new TypeError(`Unexpected fetch in test: ${url}`);
    });
  }

  it('never calls reverse geocode on load and calls it once after GPS success without auth headers', async () => {
    const fetchSpy = mockFetchWithGeo(async () => ({
      ok: true,
      status: 200,
      json: async () => delhiGeoResponse,
    } as Response));

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    expect(
      screen.getByText(
        /Your approximate location \(about 100 m\) is looked up with OpenStreetMap to suggest your area\./i
      )
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.filter(([url]) => String(url).includes('/jurisdictions'))
      ).toHaveLength(1);
    });
    expect(
      fetchSpy.mock.calls.filter(([url]) => String(url).includes('/geo/reverse'))
    ).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: /Fetch Current GPS Pin/i }));

    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.filter(([url]) => String(url).includes('/geo/reverse'))
      ).toHaveLength(1);
    });

    const geoCall = fetchSpy.mock.calls.find(([url]) =>
      String(url).includes('/geo/reverse')
    )!;
    expect(String(geoCall[0])).toContain('lat=28.74951');
    expect(String(geoCall[0])).toContain('lon=77.15923');
    const headers = (geoCall[1]?.headers ?? {}) as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
    expect(headers['X-Report-Access-Token']).toBeUndefined();

    expect(
      await screen.findByText(/Filled from your location — please check/i)
    ).toBeInTheDocument();
  });

  it('shows polite loading status, fills empty state/city/locality, and shows attribution', async () => {
    const deferred = createDeferred<Response>();
    mockFetchWithGeo(() => deferred.promise);

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Fetch Current GPS Pin/i }));

    const statusRegion = screen.getByRole('status', { name: /Location lookup status/i });
    expect(statusRegion).toHaveAttribute('aria-live', 'polite');
    expect(statusRegion).toHaveTextContent(/Finding your area…/i);

    deferred.resolve({
      ok: true,
      status: 200,
      json: async () => delhiGeoResponse,
    } as Response);

    expect(
      await screen.findByText(/Filled from your location — please check/i)
    ).toBeInTheDocument();

    const stateSelect = screen.getByLabelText(/State \/ UT/i) as HTMLSelectElement;
    const cityInput = screen.getByLabelText(/City/i) as HTMLInputElement;
    const localityInput = screen.getByLabelText(/Locality \/ Colony \/ Sector/i) as HTMLInputElement;

    expect(stateSelect.value).toBe('DL');
    expect(cityInput.value).toBe('Delhi');
    expect(localityInput.value).toBe('Bhalswa Dairy, North West Delhi');
    expect(screen.getByText('© OpenStreetMap contributors')).toBeInTheDocument();
  });

  it('does not overwrite already-filled fields and applies suggestion when "Use this" is clicked', async () => {
    mockFetchWithGeo(async () => ({
      ok: true,
      status: 200,
      json: async () => delhiGeoResponse,
    } as Response));

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    const stateSelect = screen.getByLabelText(/State \/ UT/i) as HTMLSelectElement;
    const cityInput = screen.getByLabelText(/City/i) as HTMLInputElement;
    const localityInput = screen.getByLabelText(/Locality \/ Colony \/ Sector/i) as HTMLInputElement;

    fireEvent.change(stateSelect, { target: { value: 'MH' } });
    fireEvent.change(cityInput, { target: { value: 'Pune' } });
    fireEvent.change(localityInput, { target: { value: 'Kothrud' } });

    fireEvent.click(screen.getByRole('button', { name: /Fetch Current GPS Pin/i }));

    expect(
      await screen.findByText(/Bhalswa Dairy, North West Delhi · Delhi/i)
    ).toBeInTheDocument();
    expect(screen.getByText('© OpenStreetMap contributors')).toBeInTheDocument();

    // Existing manual values must not be overwritten automatically.
    expect(stateSelect.value).toBe('MH');
    expect(cityInput.value).toBe('Pune');
    expect(localityInput.value).toBe('Kothrud');

    fireEvent.click(screen.getByRole('button', { name: /^Use this$/i }));

    expect(stateSelect.value).toBe('DL');
    expect(cityInput.value).toBe('Delhi');
    expect(localityInput.value).toBe('Bhalswa Dairy, North West Delhi');
    expect(screen.queryByRole('button', { name: /^Use this$/i })).not.toBeInTheDocument();
    expect(
      screen.getByText(/Filled from your location — please check/i)
    ).toBeInTheDocument();

    // Fields remain editable after applying the suggestion.
    fireEvent.change(localityInput, { target: { value: 'Bhalswa Dairy Gate 2' } });
    expect(localityInput.value).toBe('Bhalswa Dairy Gate 2');
  });

  it('ignores unknown state codes while filling valid city and locality', async () => {
    mockFetchWithGeo(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        in_india: true,
        state_code: 'ZZ',
        state_name: 'Unknown Territory',
        city: 'Delhi',
        locality: 'Bhalswa Dairy',
        attribution: '© OpenStreetMap contributors',
      }),
    } as Response));

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Fetch Current GPS Pin/i }));

    expect(
      await screen.findByText(/Filled from your location — please check/i)
    ).toBeInTheDocument();

    const stateSelect = screen.getByLabelText(/State \/ UT/i) as HTMLSelectElement;
    const cityInput = screen.getByLabelText(/City/i) as HTMLInputElement;
    const localityInput = screen.getByLabelText(/Locality \/ Colony \/ Sector/i) as HTMLInputElement;

    expect(stateSelect.value).toBe('');
    expect(cityInput.value).toBe('Delhi');
    expect(localityInput.value).toBe('Bhalswa Dairy');
  });

  it('shows outside-India message without changing fields when in_india is false', async () => {
    mockFetchWithGeo(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        in_india: false,
        state_code: null,
        state_name: null,
        city: null,
        locality: null,
        attribution: '© OpenStreetMap contributors',
      }),
    } as Response));

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    const stateSelect = screen.getByLabelText(/State \/ UT/i) as HTMLSelectElement;
    const cityInput = screen.getByLabelText(/City/i) as HTMLInputElement;
    const localityInput = screen.getByLabelText(/Locality \/ Colony \/ Sector/i) as HTMLInputElement;

    fireEvent.change(localityInput, { target: { value: 'Manual Locality' } });
    fireEvent.click(screen.getByRole('button', { name: /Fetch Current GPS Pin/i }));

    expect(
      await screen.findByText(
        /This location seems to be outside India\. Please choose your state manually\./i
      )
    ).toBeInTheDocument();
    expect(stateSelect.value).toBe('');
    expect(cityInput.value).toBe('');
    expect(localityInput.value).toBe('Manual Locality');
    expect(screen.getByText('© OpenStreetMap contributors')).toBeInTheDocument();
  });

  it('shows manual-entry message and leaves fields untouched on 503 GEOCODING_UNAVAILABLE', async () => {
    mockFetchWithGeo(async () => ({
      ok: false,
      status: 503,
      json: async () => ({
        error: {
          code: 'GEOCODING_UNAVAILABLE',
          message: 'Geocoding service temporarily unavailable.',
          request_id: 'req_geo_503',
        },
      }),
    } as Response));

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    const stateSelect = screen.getByLabelText(/State \/ UT/i) as HTMLSelectElement;
    const cityInput = screen.getByLabelText(/City/i) as HTMLInputElement;
    const localityInput = screen.getByLabelText(/Locality \/ Colony \/ Sector/i) as HTMLInputElement;

    fireEvent.click(screen.getByRole('button', { name: /Fetch Current GPS Pin/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("Couldn't look up your area. Please type it in.");
    expect(stateSelect.value).toBe('');
    expect(cityInput.value).toBe('');
    expect(localityInput.value).toBe('');
  });

  it('shows manual-entry message and leaves fields untouched on network error', async () => {
    mockFetchWithGeo(async () => {
      throw new TypeError('Failed to fetch');
    });

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    const stateSelect = screen.getByLabelText(/State \/ UT/i) as HTMLSelectElement;
    const cityInput = screen.getByLabelText(/City/i) as HTMLInputElement;
    const localityInput = screen.getByLabelText(/Locality \/ Colony \/ Sector/i) as HTMLInputElement;

    fireEvent.click(screen.getByRole('button', { name: /Fetch Current GPS Pin/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("Couldn't look up your area. Please type it in.");
    expect(stateSelect.value).toBe('');
    expect(cityInput.value).toBe('');
    expect(localityInput.value).toBe('');
  });

  it('ignores stale reverse-geocode response after a second GPS tap', async () => {
    const firstLookup = createDeferred<Response>();
    const secondLookup = createDeferred<Response>();
    let lookupCount = 0;

    mockGetCurrentPosition
      .mockImplementationOnce((success: PositionCallback) => {
        success(makeGeoPosition(28.74951, 77.15923));
      })
      .mockImplementationOnce((success: PositionCallback) => {
        success(makeGeoPosition(23.03386, 72.58502));
      });

    mockFetchWithGeo(() => {
      lookupCount += 1;
      return lookupCount === 1 ? firstLookup.promise : secondLookup.promise;
    });

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    // First tap triggers first pending lookup (Delhi).
    fireEvent.click(screen.getByRole('button', { name: /Fetch Current GPS Pin/i }));
    await waitFor(() => expect(lookupCount).toBe(1));

    // Second tap triggers second pending lookup (Gujarat).
    fireEvent.click(screen.getByRole('button', { name: /Refresh GPS location/i }));
    await waitFor(() => expect(lookupCount).toBe(2));

    // Second response resolves first and fills Gujarat.
    secondLookup.resolve({
      ok: true,
      status: 200,
      json: async () => gujaratGeoResponse,
    } as Response);

    const stateSelect = screen.getByLabelText(/State \/ UT/i) as HTMLSelectElement;
    const cityInput = screen.getByLabelText(/City/i) as HTMLInputElement;
    const localityInput = screen.getByLabelText(/Locality \/ Colony \/ Sector/i) as HTMLInputElement;

    await waitFor(() => {
      expect(stateSelect.value).toBe('GJ');
      expect(cityInput.value).toBe('Ahmedabad');
      expect(localityInput.value).toBe('Navrangpura');
    });

    // First (stale) response resolves later and must be ignored.
    firstLookup.resolve({
      ok: true,
      status: 200,
      json: async () => delhiGeoResponse,
    } as Response);

    // Let the stale promise settlement run through microtasks/macrotasks.
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(stateSelect.value).toBe('GJ');
    expect(cityInput.value).toBe('Ahmedabad');
    expect(localityInput.value).toBe('Navrangpura');
    expect(screen.queryByRole('button', { name: /^Use this$/i })).not.toBeInTheDocument();
  });

  it('clears pending lookup state when coordinates are removed', async () => {
    const deferred = createDeferred<Response>();
    mockFetchWithGeo(() => deferred.promise);

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Fetch Current GPS Pin/i }));
    expect(screen.getByRole('status', { name: /Location lookup status/i })).toHaveTextContent(/Finding your area…/i);

    fireEvent.click(screen.getByRole('button', { name: /Remove coordinates/i }));

    deferred.resolve({
      ok: true,
      status: 200,
      json: async () => delhiGeoResponse,
    } as Response);

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(
      screen.queryByText(/Filled from your location — please check/i)
    ).not.toBeInTheDocument();
    expect((screen.getByLabelText(/State \/ UT/i) as HTMLSelectElement).value).toBe('');
    expect((screen.getByLabelText(/City/i) as HTMLInputElement).value).toBe('');
    expect(
      (screen.getByLabelText(/Locality \/ Colony \/ Sector/i) as HTMLInputElement).value
    ).toBe('');
  });
});
