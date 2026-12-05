# Radio ambience: audio sources and licenses

The optional "old radio in the next room" ambience (off by default; started only by a tap; never on
`/live/`) plays short excerpts of the recordings below. Every file is **public domain in the United
States** and is marked Public Domain on Wikimedia Commons. Files were trimmed to a 110-second excerpt,
loudness-normalised, faded, and re-encoded as mono MP3 (40 kbps, 22.05 kHz) into `assets/audio/`.
They are lazy-loaded when the radio is switched on and are not in the offline precache. Web Audio adds
the "through a wall" sound (low-pass, telephone EQ, small room, hiss/crackle) at play time; the files
themselves are not altered beyond the trim/encode.

Why these are public domain:
- **US sound recordings published before 1926** are in the US public domain (Music Modernization Act:
  pre-1923 recordings entered the public domain on 1 Jan 2022; recordings first published 1923-1925
  entered it 100 years after publication, i.e. by 1 Jan 2026). All compositions below were published
  before 1926 (or are traditional), so the underlying works are also public domain in the US.
- **US Air Force Band recordings** are works of the United States Government (17 U.S.C. § 105) and are
  public domain in the US.

| File | Recording | Year | Source (Wikimedia Commons) | License |
|---|---|---|---|---|
| radio-rose.mp3 | "Rose Room", Joseph C. Smith's Orchestra, Victor 18473 | 1918 | https://commons.wikimedia.org/wiki/File:%22Rose_Room%22_-_Joseph_C._Smith%27s_Orchestra_-_Victor_18473_(B-21882-2)_6-3-1918.oga | Public domain (US, pre-1926 recording) |
| radio-sandman.mp3 | "The Japanese Sandman", Paul Whiteman and His Ambassador Orchestra | 1920 | https://commons.wikimedia.org/wiki/File:%22The_Japanese_Sandman%22_(1920),_by_Paul_Whiteman_and_His_Ambassador_Orchestra.oga | Public domain (US, pre-1926 recording) |
| radio-homesick.mp3 | "Homesick", Ted Lewis and his Band | 1922 | https://commons.wikimedia.org/wiki/File:Homesick_Ted_Lewis_and_his_Band.ogg | Public domain (US, pre-1926 recording) |
| radio-oneilove.mp3 | "The One I Love (Belongs to Somebody Else)", Harry Raderman's Dance Orchestra, Edison | 1924 | https://commons.wikimedia.org/wiki/File:The_One_I_Love_(Belongs_to_Somebody_Else)_-_(Edison,_1924).flac | Public domain (US, pre-1926 recording) |
| radio-three.mp3 | "Three O'Clock in the Morning" (waltz), Bar Harbor Society Orchestra, Vocalion | c.1922 | https://commons.wikimedia.org/wiki/File:Vocalion-b14287-8401.ogg | Public domain (US, pre-1926 recording) |
| radio-danse.mp3 | Saint-Saëns, "Danse macabre", Philadelphia Orchestra, Leopold Stokowski, Victor 6505 | 1925 | https://commons.wikimedia.org/wiki/File:PhiladelphiaSymphonyOrchestra-DanseMacabre.ogg | Public domain (US, pre-1926 recording) |
| radio-godrest.mp3 | "God Rest You Merry, Gentlemen", The Carol Singers, Edison | 1917 | https://commons.wikimedia.org/wiki/File:God_Rest_You_Merry,_Gentlemen.ogg | Public domain (US, pre-1926 recording; traditional carol) |
| radio-silent.mp3 | "Silent Night", Starlifter and Roots in Blue, US Air Force Band of Mid-America | 2020 | https://commons.wikimedia.org/wiki/File:Silent_Night_(2020)_-_Starlifter_and_Roots_in_Blue_-_United_States_Air_Force_Band_of_Mid-America.mp3 | Public domain (US Government work) |
| radio-holy.mp3 | "O Holy Night", Starlifter and Roots in Blue, US Air Force Band of Mid-America | 2020 | https://commons.wikimedia.org/wiki/File:O_Holy_Night_(2020)_-_Starlifter_and_Roots_in_Blue_-_United_States_Air_Force_Band_of_Mid-America.mp3 | Public domain (US Government work) |
| radio-jingle.mp3 | "Jingle Bells", Starlifter and Roots in Blue, US Air Force Band of Mid-America | 2020 | https://commons.wikimedia.org/wiki/File:Jingle_Bells_(2020)_-_Starlifter_and_Roots_in_Blue_-_United_States_Air_Force_Band_of_Mid-America.mp3 | Public domain (US Government work) |

No CC-BY files are used, so no attribution is legally required; the app footer still carries a short
credits line linking here.

## Seasonal playlists (chosen from the device date, `js/radio.js`)

| Season | Months | Tracks |
|---|---|---|
| Hallowe'en | October | Danse macabre (1925), The Japanese Sandman, Rose Room |
| Late autumn | November | The One I Love, Three O'Clock in the Morning, The Japanese Sandman, Homesick, Rose Room |
| Christmas | December | Silent Night, God Rest You Merry Gentlemen (1917), O Holy Night, Jingle Bells |
| Winter fireside | January-February | Three O'Clock in the Morning, The One I Love, Rose Room |
| Evening dance band | March-September (and fallback) | Rose Room, The Japanese Sandman, Homesick, The One I Love |

A season with fewer than three verified tracks is topped up from the general list. Nothing from any
YouTube "oldies in another room" video, and no copyrighted recording, is used.

Note: "public domain" here is US public domain. Some pre-1926 recordings may still be protected in
other countries.

## Twisted Tales radio (live Drive view), added 2026-12-04

Every track below is a **US sound recording published 1925 or earlier**, which is public domain in the US from 1 Jan 2026 (95-year term, Music Modernization Act), and each sits on Wikimedia Commons with a public-domain tag. Nothing from 1926 on is used. The ten `radio-*.mp3` files above are reused where they fit (except the three 2020 Air Force Band carols, which the live radio does not use). Source and license per track also live in the `radio_tracks` table (Supabase), which is what the app reads.

Files are 105-second loudness-normalised mono excerpts, played through Web Audio with a warm low-pass and faint hiss, ducked under every spoken line.

| File | Title | Performer / label | Year | Original archive | Commons file page | License |
|---|---|---|---|---|---|---|
| td-bonnie.mp3 | My Bonnie Lies over the Ocean | Haydn Quartet (Victor) | 1901 | Library of Congress National Jukebox | https://commons.wikimedia.org/wiki/File%3AMy_Bonnie_lies_over_the_ocean_%28Haydn_Quartet%2C_1901%29.mp3 | Public domain |
| td-clock.mp3 | Grandfather’s Clock | Edison Quartet | 1905 | Edison cylinder/disc | https://commons.wikimedia.org/wiki/File%3A%22Grandfather%27s_Clock%22_by_Henry_C._Work_%E2%80%93_sung_by_the_Edison_Quartet_%281905%29.ogg | Public domain |
| td-mayor.mp3 | The Ghost of the Mayor (overture) | Edison Gold Moulded (UCSB Cylinder Archive) | 1906 | UCSB Cylinder Archive | https://commons.wikimedia.org/wiki/File%3AThe_ghost_of_the_mayor_overture_%281906_sound_recording%29.mp3 | Public domain |
| td-battlehymn.mp3 | Battle Hymn of the Republic | Frank C. Stanley & Elise Stevenson (Edison) | 1908 | Edison | https://commons.wikimedia.org/wiki/File%3ABattle_Hymn_of_the_Republic%2C_Frank_C._Stanley%2C_Elise_Stevenson.ogg | Public domain |
| td-goldenslippers.mp3 | Golden Slippers | Fisk University Jubilee Singers (Victor) | 1909 | Library of Congress National Jukebox | https://commons.wikimedia.org/wiki/File%3AGolden_Slippers_%281909%2C_Fisk_University_Jubilee_Singers%29.mp3 | Public domain |
| td-awearyin.mp3 | Just Awearyin’ for You | Elizabeth Spencer (Edison) | 1911 | Edison | https://commons.wikimedia.org/wiki/File%3AJust_Awearyin_for_You_Elizabeth_Spencer_1911.ogg | Public domain |
| td-haunting.mp3 | That Haunting Melody | Al Jolson (Victor) | 1911 | Victor | https://commons.wikimedia.org/wiki/File%3AAl_Jolson_-_That_Haunting_Melody.ogg | Public domain |
| td-moonlightbay.mp3 | Moonlight Bay | American Quartet (Victor 17034) | 1911 | Library of Congress National Jukebox | https://commons.wikimedia.org/wiki/File%3AMoonlight_Bay_%281911_sound_recording%29.mp3 | Public domain |
| td-lostchord.mp3 | The Lost Chord | Reed Miller (Edison) | 1913 | Edison | https://commons.wikimedia.org/wiki/File%3AArthur_Sullivan%2C_The_Lost_Chord%2C_Reed_Miller_1913_%28restored_1%29.ogg | Public domain |
| td-rockages.mp3 | Rock of Ages | Edison Mixed Quartet | 1913 | Edison cylinder | https://commons.wikimedia.org/wiki/File%3AEdisonMixedQuartet_RockOfAges1913.ogg | Public domain |
| td-hallelujah.mp3 | Hallelujah Chorus (Messiah) | Edison, 1916 | 1916 | Edison | https://commons.wikimedia.org/wiki/File%3AMessiah_Hallelujah_Chorus_1916.ogg | Public domain |
| td-hesitation.mp3 | Hesitation Blues | Victor Military Band | 1916 | Victor | https://commons.wikimedia.org/wiki/File%3AHesitation_blues_-_Victor_Military_Band.ogg | Public domain |
| td-homefires.mp3 | Keep the Home Fires Burning | Frederick Wheeler et al. (Edison Diamond Disc 80283) | 1916 | Edison | https://commons.wikimedia.org/wiki/File%3AKeep_the_Home_Fires_Burning_-_Frederick_Wheeler.ogg | Public domain |
| td-redeemer.mp3 | I Know That My Redeemer Liveth | Julia Heinrich (Edison) | 1916 | Edison | https://commons.wikimedia.org/wiki/File%3AIKnowThatMyRedeemerLiveth-Julia_Heinrich.-1916.ogg | Public domain |
| td-livery.mp3 | Livery Stable Blues | Original Dixieland Jass Band (Victor) | 1917 | Victor | https://commons.wikimedia.org/wiki/File%3AOriginal_Dixieland_Jass_Band_-_Livery_Stable_Blues_%281917%29_with_hiss_reduction.ogg | Public domain |
| td-afteryou.mp3 | After You’ve Gone | Marion Harris (Victor) | 1918 | Victor | https://commons.wikimedia.org/wiki/File%3AAfter_You%27ve_Gone_%28Harris_1918_recording%29.wav | Public domain |
| td-jazzball.mp3 | At the Jazz Band Ball | Original Dixieland Jazz Band (Victor 18457) | 1918 | Library of Congress | https://commons.wikimedia.org/wiki/File%3AAt_the_jazz_band_ball_%281918_sound_recording%29.mp3 | Public domain |
| td-dry.mp3 | Every Day Will Be Sunday When the Town Goes Dry | Edward Meeker (Edison Blue Amberol 3727) | 1919 | Edison | https://commons.wikimedia.org/wiki/File%3AEvery_Day_Will_Be_Sunday_When_the_Town_Goes_Dry_-_Edward_Meeker_%281919%29.ogg | Public domain |
| td-crazy.mp3 | Crazy Blues | Mamie Smith & Her Jazz Hounds (Okeh) | 1920 | Okeh | https://commons.wikimedia.org/wiki/File%3AMamie_Smith%2C_Crazy_Blues.ogg | Public domain |
| td-yelping.mp3 | Yelping Hound Blues | Louisiana Five (Edison Blue Amberol) | 1920 | UCSB Cylinder Archive | https://commons.wikimedia.org/wiki/File%3AYelping_Hound_Blues_%281920_sound_recording%29.mp3 | Public domain |
| td-homeagain.mp3 | Home Again Blues | Victor 18760 (Library of Congress National Jukebox) | 1921 | Library of Congress National Jukebox | https://commons.wikimedia.org/wiki/File%3AHome_again_blues_%281921_sound_recording%29.mp3 | Public domain |
| td-alberta.mp3 | Downhearted Blues | Alberta Hunter | 1922 | Paramount | https://commons.wikimedia.org/wiki/File%3ADownhearted_Blues_-_Alberta_Hunter.ogg | Public domain |
| td-panama.mp3 | Panama | New Orleans Rhythm Kings (Gennett) | 1922 | Gennett | https://commons.wikimedia.org/wiki/File%3APanama_-_New_Orleans_Rhythm_Kings_%281922%29.mp3 | Public domain |
| td-runnin.mp3 | Runnin’ Wild | The Virginians (Victor 19027) | 1922 | Library of Congress National Jukebox | https://commons.wikimedia.org/wiki/File%3ARunnin%27_Wild_%281922%29_The_Virginians.mp3 | Public domain |
| td-tain.mp3 | ’Tain’t Nobody’s Bus’ness If I Do | Sara Martin with Fats Waller (Okeh) | 1922 | Okeh | https://commons.wikimedia.org/wiki/File%3A%27tain%27t_Nobody%27s_Bus%27ness_If_I_Do.ogg | Public domain |
| td-dipper.mp3 | Dippermouth Blues | King Oliver’s Creole Jazz Band | 1923 | Gennett | https://commons.wikimedia.org/wiki/File%3ADippermouth_Blues_-_KING_OLIVER%27S_JAZZ_BAND.flac | Public domain |
| td-downhearted.mp3 | Downhearted Blues | Bessie Smith (Columbia) | 1923 | Columbia | https://commons.wikimedia.org/wiki/File%3ABessie_Smith_-_Downhearted_Blues_%281923%29.ogg | Public domain |
| td-krooked.mp3 | Krooked Blues | King Oliver’s Creole Jazz Band | 1923 | Gennett | https://commons.wikimedia.org/wiki/File%3AKing_Oliver%27s_Creole_Jazz_Band--_%22Krooked_Blues%22_%281923%29.ogg | Public domain |
| td-somebody.mp3 | Somebody Loves Me | Paul Whiteman Orchestra (Victor 19414) | 1924 | Victor | https://commons.wikimedia.org/wiki/File%3ASomebody_Loves_Me-Victor_19414-Paul_Whiteman_Orchestra.mp3 | Public domain |

**Stations** (`radio_stations`): *Twisted Tales Radio* (free default, 18 tracks across every flavor, follows the road and, via `js/radio.js playlist()`, the calendar), *Midnight Parlor* (Curio Cabinet, 350 points), *Crossroads Blues* (Curio Cabinet, 450 points, Seeker rank), *Speakeasy Static*, *The Vestry* and *The Hollow Hour* (built, not yet in the Cabinet: one `cosmetic_items` row each opens them).


## The Study (study/ambient.js)
Every sound in the study (fire, rain, wind, clock, thunder, footsteps, floor creaks, the raven, the unlock chime) is
synthesized live in the browser with the Web Audio API from noise and oscillators. No recordings, samples or third-party
audio are used, so there is nothing to license. Records on the gramophone are the Twisted Tales radio tracks listed above.
