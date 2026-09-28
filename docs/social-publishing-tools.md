# Publishing through Composio: the tools, per platform

Read 2026-09-27 from Composio's live tool API (`GET https://backend.composio.dev/api/v3.1/tools?toolkit_slug=…`, our
key) and docs.composio.dev (toolkit pages, authentication, files). SDK: `@composio/core` 0.18.1. Code:
`server/social/composio.ts` (one Composio user per brand: `postbly-<brandId>`).

Tool counts: LinkedIn 25, X (`twitter`) 79, Instagram 38, Facebook 43. Only the publishing ones are below.

## Files: how our images and videos get to the platforms

Every file field takes Composio's staged-file shape `{ name, s3key, mimetype }`. The SDK stages a local file:

```ts
const file = await composio.files.upload({ file: '/abs/path/slide-1.png', toolSlug: 'LINKEDIN_CREATE_LINKED_IN_POST', toolkitSlug: 'linkedin' });
// → { name, mimetype, s3key } — pass it as the tool's file argument
```

So posting does not need Postbly's images on a public URL. The one exception is Facebook's single multi-photo
post (`FACEBOOK_CREATE_MULTI_PHOTO_POST`), which takes `photo_urls` only.

## LinkedIn — managed OAuth: yes

| Step | Tool | Key inputs |
|---|---|---|
| Who posts | `LINKEDIN_GET_MY_INFO` / `LINKEDIN_WHO_AM_I` | → person id for `urn:li:person:<id>` |
| Company pages they can post for | `LINKEDIN_GET_COMPANY_INFO` | `role: ADMINISTRATOR` → `urn:li:organization:<id>` |
| Image post (1 image) or multi-image (2–20) | `LINKEDIN_CREATE_LINKED_IN_POST` | `author` (URN), `commentary` (≤3000 chars), `images: [file…]`, `visibility` (PUBLIC…), `lifecycleState` (PUBLISHED / DRAFT) |
| Video | `LINKEDIN_UPLOAD_VIDEO` (`file` or `video_url`, MP4, waits until ready) → `LINKEDIN_CREATE_VIDEO_POST` (`video_urn`, `commentary`) | video post is **personal only** ("member-owned") |
| Read back / remove | `LINKEDIN_GET_POST_CONTENT`, `LINKEDIN_DELETE_LINKED_IN_POST` | |
| Stats | `LINKEDIN_GET_SHARE_STATS` | organizations only |

- Posting as a person needs `w_member_social`; as a company page, `w_organization_social` + an admin/content role.
  `w_member_social` and `r_organization_admin` can't be combined on the managed app (docs FAQ).
- **No document (PDF) post tool**: a Postbly carousel goes out as a multi-image post, not a swipeable document.
- No native scheduling field.

## X (`twitter`) — managed OAuth: **no** (removed 2026-02-12)

Needs our own X developer app as a custom auth config (`COMPOSIO_TWITTER_AUTH_CONFIG`). Endpoint access depends on the
X API plan we buy (403s on endpoints the plan lacks).

| Step | Tool | Key inputs |
|---|---|---|
| Who posts | `TWITTER_USER_LOOKUP_ME` | |
| Image | `TWITTER_UPLOAD_MEDIA` | `media` (file; images only, <~5 MB), `media_category: tweet_image` → media_id (expires; upload right before posting) |
| Video / GIF / big image | `TWITTER_UPLOAD_LARGE_MEDIA` → poll `TWITTER_GET_MEDIA_UPLOAD_STATUS` until `succeeded` | ≤512 MB, video ≤140 s, 30–120 s processing |
| Post | `TWITTER_CREATION_OF_A_POST` | `text` (280 weighted chars on basic tiers; URLs count 23), `media_media_ids` (**≤4**) |
| Remove | `TWITTER_POST_DELETE_BY_POST_ID` | |
| Analytics | `TWITTER_GET_POST_ANALYTICS` | **Enterprise plan only** (403 otherwise) |

- A 5–6 slide carousel does not fit (4 media max); the caption must be written short for X.
- No native scheduling field.

## Instagram — managed OAuth: yes; **Business/Creator accounts only**

| Step | Tool | Key inputs |
|---|---|---|
| Account id | `INSTAGRAM_GET_USER_INFO` (`ig_user_id: "me"`) | → IG user id |
| Quota | `INSTAGRAM_GET_IG_USER_CONTENT_PUBLISHING_LIMIT` | per-account 24 h publishing cap |
| Single image | `INSTAGRAM_POST_IG_USER_MEDIA` (`image_file` or `image_url`, **JPEG**) → `INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH` (`creation_id`) | `caption` |
| Carousel | `INSTAGRAM_CREATE_CAROUSEL_CONTAINER` (`child_image_files` 2–10, JPEG, aspect 4:5–1.91:1, width 320–1440, ≤8 MB) → `…_MEDIA_PUBLISH` | `caption` ≤2200 chars, ≤30 hashtags; container expires <24 h |
| Reel (video) | `INSTAGRAM_POST_IG_USER_MEDIA` (`video_file`, `media_type: REELS`) → publish (waits for processing, 30–120 s) | |
| Read back / insights | `INSTAGRAM_GET_IG_MEDIA`, `INSTAGRAM_GET_IG_MEDIA_INSIGHTS` (≥1,000 followers) | |

- Our slides are PNG: convert to JPEG before staging. Our 4:5 fits.
- `INSTAGRAM_CREATE_POST` / `CREATE_MEDIA_CONTAINER` are deprecated — don't use them.
- No native scheduling field.

## Facebook — managed OAuth: yes; **Pages only**

| Step | Tool | Key inputs |
|---|---|---|
| Pages they manage | `FACEBOOK_LIST_MANAGED_PAGES` | → `page_id` |
| Text / link | `FACEBOOK_CREATE_POST` | `message`, `link` |
| Single image | `FACEBOOK_CREATE_PHOTO_POST` | `photo` (file) or `url`, `message` |
| Several images in **one** post | `FACEBOOK_CREATE_MULTI_PHOTO_POST` | `photo_urls` only (**public HTTPS URLs**) |
| Video | `FACEBOOK_CREATE_VIDEO_POST` | `video` (file) or `file_url`, `description` |
| **Scheduling (native)** | `scheduled_publish_time` (UTC epoch, ≥10 min ahead, `published: false`) on post/photo/video; `FACEBOOK_GET_SCHEDULED_POSTS`, `FACEBOOK_RESCHEDULE_POST` (≤6 months), `FACEBOOK_PUBLISH_SCHEDULED_POST` | |
| Remove / insights | `FACEBOOK_DELETE_POST`, `FACEBOOK_GET_POST_INSIGHTS` | |

- `FACEBOOK_UPLOAD_PHOTOS_BATCH` takes files but makes one story per photo, not one post.
- `FACEBOOK_UPLOAD_PHOTO`, `FACEBOOK_UPLOAD_VIDEO`, `FACEBOOK_GET_USER_PAGES` are deprecated.

## What each Postbly post becomes

| Postbly post | LinkedIn | X | Instagram | Facebook |
|---|---|---|---|---|
| Single image (story / diagram / product) | image post | 1 image + short text | image post (JPEG) | photo post |
| Carousel (3–6 slides) | multi-image post (no document) | first 4 slides only | carousel (JPEG) | one multi-photo post needs public URLs; with files only one-photo-per-story |
| Video (16:9 MP4) | personal video post | video (≤140 s) | Reel | video post |
| Scheduling | ours | ours | ours | native or ours |
