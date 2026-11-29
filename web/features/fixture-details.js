(function () {
  'use strict';
  const foundations = new Map();
  const maps = new WeakMap();
  const calendarLocations = new WeakMap();
  const points = venue => venue?.coordinates;
  const address = venue => venue?.address_lines?.join(', ') || '';
  const published = fixture => !String(fixture.fixtureId).startsWith('custom:') && !fixture.simulated;
  function load(id) {
    if (!foundations.has(id)) foundations.set(id,
      (window.VTDData?.fetch || fetch)('data/current/club-foundation.json',{},id).then(response => {
      if (!response.ok) throw Error('Club locations are unavailable.');
      return response.json();
    }).then(network => ({ network, directory: BRTAClubData.directory(network) })).catch(error => {
      foundations.delete(id);
      throw error;
    }));
    return foundations.get(id);
  }
  function directions(label, venue) {
    const location = points(venue);
    const query = address(venue) || (location ? location.latitude + ',' + location.longitude : '');
    if (!query) return '<small>Location unavailable</small>';
    return '<a href="https://www.google.com/maps/search/?api=1&amp;query=' + encodeURIComponent(query) +
      '" target="_blank" rel="noopener noreferrer">' + esc(label) + ' ↗</a>';
  }

  function html(fixture) {
    if (!published(fixture)) return '';
    const date = roundDate(fixture.date, fixture.dateEstimated), venue = fixture.venue || 'Venue not published';
    const clock = BRTAFixtureRecords.time(fixture.startTime, D.meta.competition_code, D.meta.is_custom?'custom':D.meta.association);
    const hour = Number(clock.slice(0, 2));
    const time = clock ? (hour % 12 || 12) + ':' + clock.slice(2, 4) + (hour >= 12 ? ' pm' : ' am') : '';
    return '<section class="fixture-logistics" data-fixture-logistics="' + esc(fixture.fixtureId) + '"><h3>Fixture details</h3>' +
      '<div class="fixture-logistics-grid"><div><span>Home</span><b>' + teamName(fixture.home) + '</b></div>' +
      '<div><span>Away</span><b>' + teamName(fixture.away) + '</b></div>' +
      '<div><span>Date and time</span><b>' + esc([date, time].filter(Boolean).join(' · ') || 'Not published') +
      '</b></div><div><span>Playing venue</span><b>' + esc(venue) + '</b><small data-venue-side="fixture"></small></div></div><div class="vtd-fixture-actions">' +
      (fixture.status === 'Scheduled' && BRTAFixtureRecords.iso(fixture.date)
        ? '<p><button class="button secondary" type="button" data-fixture-calendar>Add to calendar (.ics)</button> <small>'+ (time ? 'Reserves about 2 hours' : 'Saved as an all-day event') +'</small></p>' : '') +
      (window.BRTAFinalsRace?.hint(fixture) || '') + '</div></section>';
  }

  async function hydrate(fixture, host) {
    const target = host.querySelector('[data-fixture-logistics]');
    if (!target || D.meta.is_custom) return;
    const section = D, meta = section.meta;
    try {
      await BRTAActivity.run('Loading fixture venue and map', async task => {
        task.stage(25, 'Reading the club directory…');
        const { network, directory } = await load(meta.association);
        if (D !== section || !target.isConnected || target.closest('.overlay')?.classList.contains('hidden')) return;
        function homeVenue(team) {
          const club = directory.clubs.get(directory.resolve(team, meta, clubBaseName(team)));
          return directory.venues.get(club?.main_venue_id);
        }
        const home = homeVenue(fixture.home);
        const assignment = (network.venue_assignments || []).find(row => row.fixture_id === fixture.fixtureId &&
          row.source?.season_id === meta.season_id) || (network.venue_assignments || []).find(row => row.scope === 'fixture' &&
          row.source?.season_id === meta.season_id && row.source?.section_code === meta.section_code &&
          String(row.round) === String(fixture.round) && row.home_team === fixture.home);
        const venueKey = BRTAClubData.key(fixture.venue);
        const isHome = venueKey && [fixture.home, clubBaseName(fixture.home)].some(name => BRTAClubData.key(name) === venueKey);
        const location = directory.venues.get(assignment?.resolved_venue_id) ||
          (isHome ? home : fixture.venue ? homeVenue(fixture.venue) : null);
        const venueAddress = address(location);
        if (venueAddress) calendarLocations.set(target, [fixture.venue, venueAddress].filter(Boolean).join(', '));
        const locations = location ? [{ id: 'fixture', name: fixture.venue, venue: location }] : [];
        const markers = locations.filter(item => BRTAClubMap.inside(points(item.venue))).map(item => ({
          id: item.id, name: item.name, coordinates: points(item.venue), group: 'section'
        }));
        target.querySelector('[data-venue-side="fixture"]').innerHTML =
          (venueAddress ? '<span>' + esc(venueAddress) + '</span>' : '') + directions('Directions', location);
        if (markers.length) {
          target.insertAdjacentHTML('beforeend', '<section><h4>Venue map</h4><div class="fixture-logistics-map" aria-label="Fixture venue map"></div><small role="status"></small></section>');
          const mapSection = target.lastElementChild;
          const controller = new AbortController();
          maps.set(target, controller);
          const status = mapSection.querySelector('[role=status]');
          const canvas = mapSection.querySelector('.fixture-logistics-map');
          try {
            task.stage(65, 'Opening the venue map…');
            const map = await BRTAClubMap.mountNetwork(canvas, markers, () => {}, {
              signal: controller.signal, selectedId: 'fixture',
              onTileError: () => { status.textContent = 'Map tiles are unavailable. The venue pin may still be visible.'; }
            });
            BRTAMaps.expandControl(canvas,'Fixture venue map',{signal:controller.signal});
            await map.ready;
          } catch (error) {
            if (error.name !== 'AbortError') status.textContent = 'The map could not load. Use the directions link above.';
          }
        }
      }, { key: 'fixture-venue' });
    } catch {
      for (const node of target.querySelectorAll('[data-venue-side]')) node.textContent = 'Location unavailable';
    }
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-fixture-calendar]');
    if (!button) return;
    const target = button.closest('[data-fixture-logistics]');
    const fixture = fixtureById(target.dataset.fixtureLogistics);
    if (!fixture || fixture.status !== 'Scheduled') return;
    const date = BRTAFixtureRecords.iso(fixture.date);
    if (!date) return;
    const entry = { ...fixture, date, kind: 'fixture', isHome: true, opponent: fixture.away,
      label: roundHeading(fixture), venue: calendarLocations.get(target) || fixture.venue };
    const url = new URL(location.href);
    const text = BRTAFixtureRecords.ics(D, fixture.home, [entry], { url: url.href });
    downloadFile(text, 'vtd-fixture-' + String(fixture.fixtureId).replace(/[^\w-]/g, '-') + '.ics', 'text/calendar;charset=utf-8');
  });

  window.BRTAFixtureDetails = { html, hydrate, closeMap(id) {
    for (const target of $(id)?.querySelectorAll('[data-fixture-logistics]') || []) maps.get(target)?.abort();
  } };
})();
/* BRTA Power Ratings 9.9g */
