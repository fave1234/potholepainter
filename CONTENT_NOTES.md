# Content notes

Everything printed on the site and in the CV PDF lives in
[`src/data/site.js`](src/data/site.js). This file records where it came from and
what still needs confirming. Until then the site stays in draft mode
(`site.draft: true`), which asks search engines not to index it.

## Confirm before going live

| Item | The site says now | What to check |
| --- | --- | --- |
| Academic rank | Associate Professor, as briefed | The OOU staff profile (CV updated January 2022) says Senior Lecturer. News items from 2024 and 2025 call him "Dr." and Head of Fine Arts. |
| Curatorial quote | Attributed to the 2016 dissertation, as briefed | Not found in the accessible text, which stops partway through chapter 2. Confirm wording and page, or change the attribution. |
| Essays 2 and 3 | Titles, venues and years as briefed, with a "Request copy" button and no abstract | No public trace found. Supply the texts or links, or remove them. |
| Essay 1 venue | Ph.D. dissertation, ABU Zaria (the brief said "ABU Zaria Press") | The repository lists an unpublished dissertation. Restore the brief's wording if the press did publish it. |
| Prices and availability | As briefed | Confirm before publishing an offer to sell. |
| Campus | Ago-Iwoye, as briefed | Some university sources place the department on the Ibogun campus. |
| M.F.A. year | Left blank | Sources give both 2000 and 2001. |
| Exhibitions after 2007 | Only jury and directorship roles, with a note on the page | Nothing found for London, Dakar or Accra. |
| Studio and gallery-liaison email | Hidden until a value is entered in `footer.contacts` | Not provided. The inquiry form addresses the university email for now. |

## Stand-in material

- **Every image is a generated stand-in** and is labelled as one on the site.
  None reproduces Dr. Oladesu's work or photographs an event, and the Chronicle
  images deliberately show no people.
- **The CV PDF is compiled from `site.js`** and says on each page that it is a
  draft, not an official university CV.

## Sources

"Brief" means the project brief.

- Hero, quote, the four works, Chronicle captions, essay titles, footer notice:
  brief.
- Thesis title, abstract excerpts, PDF link, the Odutokun precedent:
  [dissertation record](https://kubanni.abu.edu.ng/items/ee3970bd-aa55-487f-8918-47940333bf49).
- Biography, exhibitions to 2007, commissions, early-work titles:
  [J. A. Sule, M.A. thesis, ABU, 2010](https://kubanni.abu.edu.ng/items/ddd5cd66-60cb-4679-a4ba-331bd4a5058c).
  "Dotlinearism" is Sule's name for the line-and-speck surface of the 1997–2007
  work.
- Memberships, current research, university email, degrees, most of the
  publication list: the OOU staff profile (profile 279 on the university's staff
  directory).
- 2021 jury:
  [IPCEDU-2021 committee](https://ipcedu.org/?s=5&dil=en).
- 2024 and 2025 festival direction:
  [Lagos Times](https://thelagostimes.com/organisers-unveil-festival-of-art-for-economic-development-3rd-edition/),
  [Newsroom Nigeria](https://www.newsroomnigeria.com/fourth-edition-of-the-festival-of-art-for-economic-development-sets-to-illuminate-cross-border-trade/).
- Publication links are stored with each entry in `site.js`.

**Left out on purpose:** personal email, phone number, full date of birth and
home address. Add any of these only with his permission.

## Replacing material

- **Artwork and event photographs:** add the file to `src/assets/plates/` under
  a new name, point `image` at it and set `standIn: false`, which removes the
  label. Crop artwork photos to the edge of the work: its proportions set the
  shape on the wall, and `heightCm` sets its size relative to the others.
- **Official CV:** save it under a new name such as
  `public/cv/oladesu-cv-official.pdf`, set `cv.file` to that path and
  `cv.generate` to `false`. The size label updates itself.
- **Inquiry form:** by default it opens a draft in the visitor's email app. To
  receive submissions directly, set `inquiry.endpoint` to a form service that
  accepts a cross-origin JSON `POST`.
- **Going live:** set `site.draft` to `false`.
