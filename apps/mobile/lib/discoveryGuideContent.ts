// Guide content is tied to app routes and controls.
import type { ScreenGuideEntry } from './discoveryCatalog';

export const SCREEN_GUIDES: Record<string, ScreenGuideEntry> = {
  map: {
    screenKey: 'map',
    titleKey: 'discovery.guides.map.title',
    title: 'Map',
    purpose: 'Use the map to find your constituency and open the records behind it.',
    verifiedRoute: '/(tabs)',
    category: 'primary',
    topics: [
      {
        id: 'geography',
        title: 'Choose a place',
        body: 'Start at India and tap a state, or use the state selector. In a state, tap a constituency or use the map search. Use the language control to change the labels.',
      },
      {
        id: 'snapshot',
        title: 'Constituency snapshot',
        body: 'Tap a seat to open its snapshot. Scroll inside the snapshot to find the representative, results and shortcuts to the full record. Swipe the map outside the card to move the map.',
      },
      {
        id: 'legend',
        title: 'Legend and map controls',
        body: 'Open the legend to understand party colours and symbols. Pinch to zoom. Use Reset to restore the map view, 3D to change perspective, and Locate to ask the phone for your location.',
      },
      {
        id: 'compare',
        title: 'Compare and look up',
        body: 'In a state view, use Compare to pick seats. Open the constituency hierarchy for connected geographies and published polling stations. Use the seat comparison shortcut for the November delimitation draft.',
      },
      {
        id: 'data',
        title: 'Reading map colours',
        body: 'Colours describe the available election result. Check the full record for election year, by-elections and the current representative. Geolocation and booth coverage vary.',
      },
      {
        id: 'directory',
        title: 'Browse without the interactive map',
        body: 'Use the state selector and open a constituency from the list. Party seat totals refer to the election shown. Use the numbered result or seat comparison link to continue.',
      },
    ],
  },
  explore: {
    screenKey: 'explore',
    titleKey: 'discovery.guides.explore.title',
    title: 'Explore',
    purpose:
      'Browse constituencies and open the related profiles, party directory and election records.',
    verifiedRoute: '/(tabs)/explore',
    category: 'primary',
    topics: [
      {
        id: 'search',
        title: 'Search and sort',
        body: 'Choose a state and type a constituency name or number. Use Sort and Filters to narrow by the available party, district, reservation classification or election controls. Clear a filter when changing the search.',
      },
      {
        id: 'results',
        title: 'Open a result',
        body: 'Tap a constituency to see its current record and election history. Where a representative is available, open the profile for biography and sourced disclosures.',
      },
      {
        id: 'parties',
        title: 'Political party directory',
        body: 'Open Political Parties to search registry names and abbreviations. Tap a party to read its record and open its official Page where one has been verified.',
      },
    ],
  },
  community: {
    screenKey: 'community',
    titleKey: 'discovery.guides.community.title',
    title: 'Community',
    purpose:
      'Find Feed, Shorts and Live in the same place. Choose a section to browse, create or watch.',
    verifiedRoute: '/(tabs)/community',
    category: 'primary',
    topics: [
      {
        id: 'sections',
        title: 'Choose a section',
        body: 'Use the Community section selector. Feed is for posts and discussions, Shorts is for uploaded videos, and Live is for broadcasts and replays. The guide follows the selected section.',
      },
      {
        id: 'find',
        title: 'Search and switch geography',
        body: 'Search the current section using its search control. Use the section’s geography picker to change from national to state or constituency content where supported.',
      },
      {
        id: 'inbox',
        title: 'Messages and notifications',
        body: 'Open Messages to reach Chats or Requests. Open the bell to read notifications and jump to the item they refer to.',
      },
    ],
  },
  news: {
    screenKey: 'news',
    titleKey: 'discovery.guides.news.title',
    title: 'News',
    purpose:
      'Browse stories by geography, language, category and format, then read the publisher’s coverage.',
    verifiedRoute: '/(tabs)/news',
    category: 'primary',
    topics: [
      {
        id: 'filters',
        title: 'Choose geography and language',
        body: 'Choose the area and content language independently. Switching the area may change available publishers. Choose All or clear filters to broaden a narrow result.',
      },
      {
        id: 'categories',
        title: 'Choose a category',
        body: 'Select Top, Politics, Elections, Governance, Economy, Regional, Breaking or Video. Breaking depends on published recent coverage. Video shows links from publishers whose item is classified as video.',
      },
      {
        id: 'refresh',
        title: 'Refresh and search',
        body: 'Pull down to request the latest results. Search within the feed and check the story time and publisher. Change one filter at a time if no stories match.',
      },
      {
        id: 'read',
        title: 'Read, save and share',
        body: 'Tap a story for Reader or its publisher page. Use available save or share actions from the article. Publisher links are the place to confirm the full story.',
      },
      {
        id: 'languages',
        title: 'News language',
        body: 'Use the language picker to choose the language of the original story. You can keep the app interface in a different language. A language or state may have fewer publishers.',
      },
      {
        id: 'video',
        title: 'Video and breaking news',
        body: 'Use Video to find stories classified as video or Breaking for recent reports marked as breaking. Open the story to confirm the publisher, time and available playback.',
      },
    ],
  },
  more: {
    screenKey: 'more',
    titleKey: 'discovery.guides.more.title',
    title: 'More',
    purpose:
      'Find tools outside the bottom navigation. Expand a group to see its pages, or search Discovery for a specific action.',
    verifiedRoute: '/(tabs)/more',
    category: 'primary',
    topics: [
      {
        id: 'people',
        title: 'Pages & Leaders',
        body: 'Open the featured card to browse aspirants and representatives or manage your personal Page. Political party profiles and official party Pages have their own directory.',
      },
      {
        id: 'civic',
        title: 'Civic & Representation',
        body: 'Open Civic Dashboard, Parliament, Civic Metrics, Local Bodies, Delimitation or Election Results. Each screen offers help for its own filters and records.',
      },
      {
        id: 'leadership',
        title: 'Leadership & Campaigns',
        body: 'Open Leadership Academy for learning, Politician Portal for its published lists, or Campaign Manager for eligible workspaces.',
      },
      {
        id: 'media',
        title: 'Community & Media',
        body: 'Open Newsroom, Live or Shorts. Feed is under Community. Use the guide inside each section for posting, playback and review rules.',
      },
      {
        id: 'tools',
        title: 'Tools & Account',
        body: 'Open Profile, Messages, Invite friends, Notifications, AI Assistant or Moderation as available. Use Search for people and records, or Discovery Search for help topics.',
      },
    ],
  },
  profile: {
    screenKey: 'profile',
    titleKey: 'discovery.guides.profile.title',
    title: 'Profile',
    purpose: 'Manage your account, public identity, preferences and contributor verification.',
    verifiedRoute: '/(tabs)/profile',
    category: 'primary',
    topics: [
      {
        id: 'identity',
        title: 'Edit and preview your profile',
        body: 'Use Edit Profile to update your identity or photo. Open your public profile to see what other members can find. Discoverability is a setting you control.',
      },
      {
        id: 'verification',
        title: 'Verify to contribute',
        body: 'Start or resume verification from the contributor row. Use the legal details requested, take your own selfie, review the terms and submit. The same reviewed status is used across the app.',
      },
      {
        id: 'settings',
        title: 'Language and appearance',
        body: 'Use the language controls for the interface and the appearance options for Light, Dark or System. Your keyboard language controls what you type.',
      },
      {
        id: 'privacy',
        title: 'Account and saved activity',
        body: 'Open notification settings to change alert preferences. Your local recent items can be cleared separately. Sign out from the account card when using a shared handset.',
      },
      {
        id: 'identity_details',
        title: 'Enter verification details',
        body: 'Enter your legal name and the contact details the form asks for. Check the phone number before continuing to the selfie.',
      },
      {
        id: 'selfie',
        title: 'Take the verification selfie',
        body: 'Allow the camera if asked. Keep your face visible and take your own selfie. Review the image and retake it if it is unclear.',
      },
      {
        id: 'terms',
        title: 'Review terms and submit',
        body: 'Read and accept the displayed terms if you agree, then submit the verification form once. Wait for the confirmation before leaving.',
      },
      {
        id: 'submitted',
        title: 'Check verification status',
        body: 'Return to Profile to check the outcome. If the review requests a correction, follow the instructions there and resubmit the requested information.',
      },
    ],
  },
  dashboard: {
    screenKey: 'dashboard',
    titleKey: 'discovery.guides.dashboard.title',
    title: 'Civic Dashboard',
    purpose:
      'Report a civic concern, follow dated pledges, and inspect recorded public activity for the selected area.',
    verifiedRoute: '/dashboard',
    category: 'civic',
    topics: [
      {
        id: 'issues',
        title: 'Issues',
        body: 'Choose constituency, state or national scope. Use status and category filters, then tap an issue. Change to a specific state before starting a new report.',
      },
      {
        id: 'report',
        title: 'Submit an issue',
        body: 'Enter a clear title, describe what happened and select the category, location and severity. Add relevant evidence within the form limits. Review the submission before sending.',
      },
      {
        id: 'promises',
        title: 'Promises',
        body: 'Select the national or state scope, open a pledge and read its evidence and status. Pull down to check for updates. Follow or unfollow a pledge while signed in using its follow control.',
      },
      {
        id: 'activity',
        title: 'Activity and response counts',
        body: 'Read the response totals for the scope shown. They represent recorded Poligram activity and should be read with that scope, especially where participation is small.',
      },
      {
        id: 'export',
        title: 'Export',
        body: 'Open Export, review the selected scope and coverage, then tap Share CSV when records are available. The file contains the issues in the export for that scope.',
      },
      {
        id: 'filters',
        title: 'Issue status and category',
        body: 'Use status and category together to narrow the list. Clear filters if the expected item disappears. Open a record to distinguish user reports, moderation and authority actions.',
      },
      {
        id: 'pledge_evidence',
        title: 'Pledge evidence and updates',
        body: 'Read the dated pledge, source and latest evidence. Check the displayed verification time after refresh. A followed pledge remains tied to your signed-in account.',
      },
    ],
  },
  intelligence: {
    screenKey: 'intelligence',
    titleKey: 'discovery.guides.intelligence.title',
    title: 'Intelligence',
    purpose: 'Review recorded election and representation breakdowns for the selected state.',
    verifiedRoute: '/(tabs)/intelligence',
    category: 'civic',
    topics: [
      {
        id: 'scope',
        title: 'Choose a state',
        body: 'Use the state selector to load its breakdown. Check the election or term label before comparing pages.',
      },
      {
        id: 'distribution',
        title: 'Party and reservation breakdowns',
        body: 'Read the party and constituency classifications shown for that state. Use district groupings to narrow the area and open a seat from the appropriate list.',
      },
      {
        id: 'timeline',
        title: 'Read summaries in context',
        body: 'Check dates, coverage and source labels on any timeline or insight displayed. For specific election results and by-elections, open Election Results or the constituency history.',
      },
    ],
  },
  constituency_detail: {
    screenKey: 'constituency_detail',
    titleKey: 'discovery.guides.constituencyDetail.title',
    title: 'Constituency',
    purpose:
      'Explore one constituency’s representative, election history, issues and local context.',
    verifiedRoute: '/constituency/[id]',
    entryRoute: '/(tabs)/explore',
    category: 'civic',
    topics: [
      {
        id: 'overview',
        title: 'Overview',
        body: 'Check the place and seat type at the top. Use the profile shortcut to read the current representative’s record when available. Read turnout and elector counts with their election year.',
      },
      {
        id: 'history',
        title: 'Election history and candidates',
        body: 'Switch to History and select a recorded year or contest. Open a podium candidate’s profile for any verified portrait, filing, assets or case information attached to that contest.',
      },
      {
        id: 'xray',
        title: 'Candidate disclosures',
        body: 'Open candidate records within the constituency. Read the filing and the year before comparing assets, liabilities or declared cases. A filing records a disclosure made at that election.',
      },
      {
        id: 'demographics',
        title: 'Demographics',
        body: 'Check whether a figure describes electors or census population. Read the year and geography first and use the source link when present.',
      },
      {
        id: 'issues',
        title: 'Civic issues',
        body: 'Open Issues to check records linked to the seat. Tap an item to read evidence and progress, or start a report from the Civic Dashboard.',
      },
      {
        id: 'pulse',
        title: 'Local pulse',
        body: 'Read participation and the geography shown for the local pulse. Its figures reflect the records and responses available in Poligram.',
      },
      {
        id: 'news',
        title: 'Constituency news',
        body: 'Open the News tab for related stories and follow the publisher link for the full report. Regional and language filters are available in the main News tab.',
      },
    ],
  },
  parliament: {
    screenKey: 'parliament',
    titleKey: 'discovery.guides.parliament.title',
    title: 'Parliament',
    purpose: 'Find Lok Sabha and Rajya Sabha members and the records Poligram can source for them.',
    verifiedRoute: '/parliament',
    category: 'civic',
    topics: [
      {
        id: 'overview',
        title: 'Overview',
        body: 'Choose India or a state. Use the overview for seat and party summaries, then switch to the house you need.',
      },
      {
        id: 'lok_sabha',
        title: 'Lok Sabha',
        body: 'Open Lok Sabha and use the state and party filters if available. Tap a member to see their constituency, biography and dated disclosures where recorded.',
      },
      {
        id: 'rajya_sabha',
        title: 'Rajya Sabha',
        body: 'Open Rajya Sabha and use the state or party filters. Tap a member to see the term and profile. The state represented and the term belong to the selected member record.',
      },
      {
        id: 'profiles',
        title: 'Read member records',
        body: 'Use the profile’s source links to check biographies, portraits and filings. Treat assets or declared cases as dated disclosures.',
      },
    ],
  },
  civic_metrics: {
    screenKey: 'civic_metrics',
    titleKey: 'discovery.guides.civicMetrics.title',
    title: 'Civic Metrics',
    purpose:
      'Read public records by state or national scope. Pull down to refresh the current section.',
    verifiedRoute: '/civic-metrics',
    category: 'civic',
    topics: [
      {
        id: 'budget',
        title: 'Budget',
        body: 'Choose the jurisdiction and read the amount with its financial year, units and source. Follow the official budget link where offered.',
      },
      {
        id: 'bills',
        title: 'Bills',
        body: 'Open a bill, then read its published status and text. Check the date before treating a proposal as approved.',
      },
      {
        id: 'schemes',
        title: 'Schemes',
        body: 'Read the scheme’s description and applicable area. Use its official link to confirm eligibility and submit an application with the relevant authority.',
      },
      {
        id: 'projects',
        title: 'Projects',
        body: 'Open a project and read the status with its source and date. A progress update covers the milestone described by the cited record.',
      },
      {
        id: 'rti',
        title: 'RTI',
        body: 'Use the guidance to identify the right public authority. Open the official filing route when appropriate. A draft or record in Poligram does not constitute a government filing.',
      },
      {
        id: 'hearings',
        title: 'Hearings',
        body: 'Switch between upcoming hearings and past records. Read the date, location, organizer and notice. Confirm any rescheduling on the official page before attending.',
      },
    ],
  },
  local_bodies: {
    screenKey: 'local_bodies',
    titleKey: 'discovery.guides.localBodies.title',
    title: 'Local Bodies',
    purpose: 'Look up published rural local body election records for available states and terms.',
    verifiedRoute: '/local-bodies',
    category: 'civic',
    topics: [
      {
        id: 'districts',
        title: 'Choose a district',
        body: 'Choose a supported state, then find a district in the list or search. Check the election year shown for the directory. Andhra Pradesh district results can include ZPTC representatives.',
      },
      {
        id: 'mandals',
        title: 'Choose a mandal',
        body: 'At district level, tap a mandal to see its panchayats. Use the breadcrumb to return to the district. Andhra Pradesh mandal results can include MPTC representatives.',
      },
      {
        id: 'gps',
        title: 'Find a panchayat',
        body: 'Search or tap a gram panchayat from the mandal list. The search applies to the level you are viewing.',
      },
      {
        id: 'gp_detail',
        title: 'Open a rural representative',
        body: 'Tap a sarpanch or ward member whose details are listed. The profile shows the recorded office and source. Use the correction option, where offered, to submit evidence for review.',
      },
    ],
  },
  hierarchy: {
    screenKey: 'hierarchy',
    titleKey: 'discovery.guides.hierarchy.title',
    title: 'Constituency hierarchy',
    purpose: 'Trace the recorded relationship between places, constituencies and polling stations.',
    verifiedRoute: '/hierarchy/[id]',
    entryRoute: '/(tabs)',
    category: 'civic',
    topics: [
      {
        id: 'levels',
        title: 'Browse the hierarchy',
        body: 'Use the breadcrumb and connected rows to move between supported levels. Check each geography label before using it as a current boundary.',
      },
      {
        id: 'booths',
        title: 'Polling stations',
        body: 'Open the booth list for a constituency when supplied. Check the station number and published details. For your own assignment, confirm it with the Election Commission.',
      },
    ],
  },
  departments: {
    screenKey: 'departments',
    titleKey: 'discovery.guides.departments.title',
    title: 'Departments',
    purpose: 'Use the directory to find a department or contact for a civic topic.',
    verifiedRoute: '/departments/dashboard',
    category: 'civic',
    topics: [
      {
        id: 'department',
        title: 'Find a department',
        body: 'Choose the jurisdiction and inspect the listed contacts or services. Use source links or contact actions when they are present.',
      },
      {
        id: 'records',
        title: 'Check the scope',
        body: 'Check whether a department contact covers your issue and where it operates. Use Civic Dashboard to manage a Poligram issue separately.',
      },
    ],
  },
  delimitation_index: {
    screenKey: 'delimitation_index',
    titleKey: 'delimitation.title',
    title: 'Delimitation',
    purpose:
      'Read the November 2026 proposal, compare seat counts and follow dated parliamentary records.',
    verifiedRoute: '/delimitation',
    category: 'civic',
    topics: [
      {
        id: 'overview',
        title: 'November draft',
        body: 'Start at Overview to read the proposal and open the published amendment text. The boundary orders link takes you to existing and historical orders.',
      },
      {
        id: 'seats',
        route: '/delimitation?tab=seats',
        title: 'Seat comparison',
        body: 'Select a state or view all jurisdictions. The left number is the current seat count and the right applies the draft’s percentage. A fractional value is arithmetic. Share opens the same comparison by state.',
      },
      {
        id: 'timeline',
        route: '/delimitation?tab=timeline',
        title: 'Timeline and coverage',
        body: 'Review announced sittings separately from dated parliamentary milestones. Open a source for evidence and pull down to refresh. News links describe coverage, while Parliament records supply official milestones.',
      },
    ],
  },
  feed: {
    screenKey: 'feed',
    titleKey: 'tabs.feed',
    title: 'Feed',
    purpose:
      'Read and discuss posts, find older content, and publish when your contributor access allows it.',
    verifiedRoute: '/(tabs)/feed',
    category: 'media',
    topics: [
      {
        id: 'filters',
        title: 'Geography, sorting and archive',
        body: 'Choose National, State or Constituency where available. Switch between Latest and Archive. Open Filters to sort, choose a post type or select Following where shown.',
      },
      {
        id: 'compose',
        title: 'Write and publish',
        body: 'Tap the compose button. Choose the post type and audience, write in your keyboard language, and add optional media or links when shown. Check the preview, limits and selected audience before submitting.',
      },
      {
        id: 'poll',
        title: 'Create or vote in a poll',
        body: 'Choose Poll when writing a post, enter the question and add choices. On a published poll, read the choices before voting, then check the selection or results shown.',
      },
      {
        id: 'comments',
        title: 'Read and join a discussion',
        body: 'Tap a post or its comment button. Read the thread, use Reply where available, and use the options on your own comment to edit or remove it. Use the keyboard language you prefer.',
      },
      {
        id: 'actions',
        title: 'React, follow and manage',
        body: 'Use the visible reaction, upvote, follow, share or save controls. Open a post’s menu for report or moderation actions. Edit or delete appears for your own posts where allowed.',
      },
      {
        id: 'attachments',
        title: 'Attach media and links',
        body: 'Add photos or videos from your device with the media control. Paste a full link in the link field and add it explicitly. Use Remove to replace attachments before posting. Follow the limits displayed in the composer.',
      },
      {
        id: 'post_types',
        title: 'Discussion, news, opinion and polls',
        body: 'Choose the type that matches what you are writing. For news, identify the publisher or link to your source where applicable. For a poll, add distinct choices before publishing.',
      },
      {
        id: 'archive',
        title: 'Archive and Following',
        body: 'Use Archive for older posts under the same geography. Use Following where shown to narrow the list to accounts you follow. If you see no matching posts, try Latest or broaden the geography.',
      },
    ],
  },
  shorts: {
    screenKey: 'shorts',
    titleKey: 'tabs.shorts',
    title: 'Shorts',
    purpose: 'Watch short videos uploaded to Poligram and submit original video from your device.',
    verifiedRoute: '/(tabs)/shorts',
    category: 'media',
    topics: [
      {
        id: 'browse',
        title: 'Browse and search',
        body: 'Choose geography, Latest or Archive, then tap a video. Search in Community to narrow results. Swipe between videos in the player.',
      },
      {
        id: 'playback',
        title: 'Play and interact',
        body: 'Use the player controls and the like, comments or share actions where present. Open comments to read, write or reply with the selected keyboard language.',
      },
      {
        id: 'upload',
        title: 'Upload an original video',
        body: 'Tap Upload, choose a supported video from your device, fill in the metadata the composer requests, and agree to the upload terms. Check geography and any review status after submission.',
      },
      {
        id: 'comments',
        title: 'Shorts comments',
        body: 'Open Comments on a video. Scroll down for older comments when offered and sign in to write. Open the edit or delete control next to your own comment to change it.',
      },
    ],
  },
  live_feed: {
    screenKey: 'live_feed',
    titleKey: 'tabs.live',
    title: 'Live',
    purpose: 'Find broadcasts, scheduled events and recorded replays when available.',
    verifiedRoute: '/(tabs)/live',
    category: 'media',
    topics: [
      {
        id: 'browse',
        title: 'Browse live, scheduled and archived items',
        body: 'Use geography, category, Recent or Archive and verified-host controls. Open a stream card to watch or see its scheduled information.',
      },
      {
        id: 'replay',
        title: 'Watch a replay',
        body: 'Choose a completed broadcast with a replay. Wait for the player and use its playback controls. Some completed broadcasts do not have a playable recording.',
      },
      {
        id: 'go_live',
        title: 'Start broadcasting',
        body: 'Tap Go Live. Complete contributor verification if asked, enter the event details, then open the browser Studio to start the broadcast. Reviewers use the separate review queue.',
      },
    ],
  },
  journalist: {
    screenKey: 'journalist',
    titleKey: 'discovery.guides.journalist.title',
    title: 'Newsroom',
    purpose: 'Browse the reports and journalist records available to Newsroom.',
    verifiedRoute: '/journalist',
    category: 'media',
    topics: [
      {
        id: 'news',
        title: 'News and breaking',
        body: 'Open News or Breaking and read the publisher and date. Tap a story to read its source where offered.',
      },
      {
        id: 'factcheck',
        title: 'Fact checks',
        body: 'Read published checks and the sources linked to the claim. The list reflects material available for the selected section.',
      },
      {
        id: 'journalists',
        title: 'Journalist directory',
        body: 'Open Journalists to inspect listed profiles. Check any displayed identity or verification before relying on a profile.',
      },
    ],
  },
  leadership_academy: {
    screenKey: 'leadership_academy',
    titleKey: 'discovery.guides.leadershipAcademy.title',
    title: 'Leadership Academy',
    purpose:
      'Open learning modules, track challenge progress, and find other aspiring civic leaders.',
    verifiedRoute: '/leadership-academy',
    category: 'media',
    topics: [
      {
        id: 'modules',
        title: 'Modules and lessons',
        body: 'Choose a module and read its lesson content. Open the module details for progress and any completion action offered after reading.',
      },
      {
        id: 'challenges',
        title: 'Challenges',
        body: 'Check a challenge’s requirements and progress. Status and recognition depend on the activity recorded for your account.',
      },
      {
        id: 'badges',
        title: 'Badges',
        body: 'Open Badges to see earned records. Sign in to view personal progress.',
      },
      {
        id: 'community',
        title: 'Aspiring leaders',
        body: 'Open the aspiring leaders section to see published profiles. Follow the registration shortcut to Pages & Leaders if you want to submit your own aspirant profile.',
      },
      {
        id: 'lesson',
        title: 'Lesson, sources and quiz',
        body: 'Read the module’s sections or open its credited video and sources. Where a quiz is included, answer every question before submitting. Review the score and explanations, then retry if you want to practice.',
      },
    ],
  },
  pages_leaders: {
    screenKey: 'pages_leaders',
    titleKey: 'pages.screenTitle',
    title: 'Pages & Leaders',
    purpose:
      'Find public representatives and verified civic aspirants, or manage your personal Page.',
    verifiedRoute: '/pages',
    category: 'media',
    topics: [
      {
        id: 'aspirants',
        route: '/pages?tab=aspirants',
        title: 'Emerging civic leaders',
        body: 'Open Civic Aspirants to view available profiles and endorse where eligible. Start registration here if you want to appear as an aspirant.',
      },
      {
        id: 'registration',
        route: '/pages?tab=aspirants',
        title: 'Register as a civic aspirant',
        body: 'Enter your civic goals, location and optional party intent or Independent. Review the visibility choice and submit. Treat declared intent and official candidacy as separate records.',
      },
      {
        id: 'politicians',
        title: 'Representatives and parties',
        body: 'Choose a state to see its representative directory. Open a profile for available detail or use the Political Parties shortcut to see the registry and verified Pages.',
      },
      {
        id: 'my_page',
        route: '/pages?tab=my_page',
        title: 'My Page',
        body: 'Sign in to manage your own Page and posts. Check your visibility and open your public profile to preview what others see. Organization and party Page access uses separate roles.',
      },
      {
        id: 'people',
        route: '/search?scope=people',
        title: 'Find people and manage discovery',
        body: 'Open People from My Page to browse members who have chosen to appear there. Search by display name, or turn on Appear in People search in Edit Profile so other members can find you.',
      },
      {
        id: 'leader_profile',
        title: 'Aspirant profiles and posts',
        body: 'Check the owner’s name, area and verification. Browse published posts. Use follow or endorse controls when shown and confirm whether you are viewing a personal profile or an official Page.',
      },
    ],
  },
  publisher_page: {
    screenKey: 'publisher_page',
    titleKey: 'pages.screenTitle',
    title: 'Organization Page',
    purpose: 'Open an organization’s Page from a byline to see the posts and Shorts it has published on Poligram.',
    verifiedRoute: '/pages/[id]',
    entryRoute: '/community',
    category: 'media',
    topics: [
      {
        id: 'read',
        title: 'Read the Page’s work',
        body: 'Tap the organization name on a post or Short. Switch between Posts and Shorts on its Page, then select an item to read or play it.',
      },
      {
        id: 'member',
        title: 'Find a member profile',
        body: 'A member’s own byline opens their personal profile. Use People to find a member by display name and message them when that action is available.',
        route: '/search?scope=people',
      },
    ],
  },
  politician_portal: {
    screenKey: 'politician_portal',
    titleKey: 'discovery.guides.politicianPortal.title',
    title: 'Politician Portal',
    purpose: 'Browse the politician, events, manifesto and survey records this account can access.',
    verifiedRoute: '/politician-portal',
    category: 'media',
    topics: [
      {
        id: 'politicians',
        title: 'Politicians',
        body: 'Choose a listed profile and inspect the recorded identity and details shown.',
      },
      {
        id: 'events',
        title: 'Events',
        body: 'Read the date and organizer. Use RSVP for an upcoming event when offered, then check the response shown. Confirm changes with the organizer.',
      },
      {
        id: 'manifestos',
        title: 'Manifestos',
        body: 'Read the published year, party or politician and any attribution on each record.',
      },
      {
        id: 'surveys',
        title: 'Surveys',
        body: 'Read each survey’s description, listed questions and available response totals. The directory summarizes survey records.',
      },
    ],
  },
  live_election: {
    screenKey: 'live_election',
    titleKey: 'more.tiles.electionResults',
    title: 'Election Results',
    purpose:
      'Find recorded Assembly contests and use the official election service for counting updates.',
    verifiedRoute: '/live-election',
    category: 'media',
    topics: [
      {
        id: 'archive',
        title: 'State, year and constituency',
        body: 'Choose a state and an available election year, then search for a constituency. Tap a result to open the matching contest in the constituency’s history.',
      },
      {
        id: 'official',
        title: 'Current official results',
        body: 'Open the Election Commission link for official trends and declarations during counting. Check the contest, timestamp and result status there.',
      },
      {
        id: 'candidates',
        title: 'Candidate records',
        body: 'From a contest, open the candidate record for disclosures that have been matched to that election and seat.',
      },
    ],
  },
  live_player: {
    screenKey: 'live_player',
    titleKey: 'discovery.guides.livePlayer.title',
    title: 'Live player',
    purpose: 'Watch the selected live event or replay and use interaction controls where allowed.',
    verifiedRoute: '/live/[id]',
    entryRoute: '/(tabs)/live',
    category: 'media',
    topics: [
      {
        id: 'watch',
        title: 'Playback',
        body: 'Check whether the event is scheduled, broadcasting or ended. Open the stream when ready. If it is unavailable, retry or return to Live to check the event status.',
      },
      {
        id: 'chat',
        title: 'Chat and moderation',
        body: 'Read the conversation and sign in to send a message if chat is available. Use the displayed report tools for rule violations.',
      },
      {
        id: 'share',
        title: 'Share and return',
        body: 'Use Share to send the event link or back to choose another broadcast. A replay requires a recording for that event.',
      },
    ],
  },
  go_live: {
    screenKey: 'go_live',
    titleKey: 'discovery.guides.goLive.title',
    title: 'Go Live',
    purpose: 'Set up a broadcast and open Poligram Studio in your phone’s browser.',
    verifiedRoute: '/live/go-live',
    category: 'media',
    topics: [
      {
        id: 'access',
        title: 'Contributor access',
        body: 'Sign in, confirm your email and complete contributor verification if requested. On an authorized Staging test account, look for the test broadcast notice.',
      },
      {
        id: 'setup',
        title: 'Event details',
        body: 'Choose a category and add optional tags. The studio uses your current state and app language. Review the screen before opening the browser.',
      },
      {
        id: 'studio',
        title: 'Studio and replay',
        body: 'Open Studio and allow camera and microphone for a broadcast. Start and end there. Check the event in Live afterward for its published state or replay.',
      },
      {
        id: 'permissions',
        title: 'Camera and microphone',
        body: 'Allow camera and microphone in the browser Studio only when you are ready. Preview the stream and choose Start from Studio. End the session there and check that the app shows the correct status.',
      },
    ],
  },
  live_distribution: {
    screenKey: 'live_distribution',
    titleKey: 'discovery.guides.liveDistribution.title',
    title: 'Live distribution',
    purpose: 'Review the selected broadcast’s distribution options and its replay status.',
    verifiedRoute: '/live/distribution',
    entryRoute: '/(tabs)/live',
    category: 'media',
    topics: [
      {
        id: 'links',
        title: 'Playback and distribution links',
        body: 'Open the available links for this broadcast and confirm they refer to the event you intend to share. Use the event or replay link where available.',
      },
      {
        id: 'status',
        title: 'Check readiness',
        body: 'Check the broadcast status before sharing. If a processing or access warning appears, return to the event and verify the recording or role.',
      },
    ],
  },
  live_moderation_queue: {
    screenKey: 'live_moderation_queue',
    titleKey: 'discovery.guides.liveModeration.title',
    title: 'Live review queue',
    purpose: 'Review submitted Live events when your account has moderator access.',
    verifiedRoute: '/live/moderation-queue',
    category: 'media',
    topics: [
      {
        id: 'review',
        title: 'Inspect the submission',
        body: 'Open the queue and read the requested event and host information. Apply the review policy using the available decision and reason fields.',
      },
      {
        id: 'actions',
        title: 'Approve or reject',
        body: 'Confirm the event and decision before saving. Check the new status afterward. Only approve events that meet the rules.',
      },
    ],
  },
  campaign_manager: {
    screenKey: 'campaign_manager',
    titleKey: 'more.tiles.campaignManager',
    title: 'Campaign Manager',
    purpose:
      'Use the campaign workspace assigned to your account. Each delivery channel shows its own access and availability.',
    verifiedRoute: '/campaign-manager',
    category: 'media',
    topics: [
      {
        id: 'overview',
        title: 'Campaign overview and creation',
        body: 'Choose a campaign or tap Create Campaign. Scroll through the form, fill in the campaign details and tap each date field to pick a day on its calendar. Save the draft and check that its name and scope appear in the workspace.',
      },
      {
        id: 'outreach',
        title: 'Outreach',
        body: 'Choose WhatsApp Chat, WhatsApp Status, Facebook Page or Voice. You can prepare a WhatsApp share immediately. Facebook publishing and voice history use the selected campaign workspace.',
      },
      {
        id: 'facebook',
        title: 'Facebook Page publishing',
        body: 'Connect a Page your account can manage and review the permissions. Choose a Page, prepare the publication and review the schedule or publish action available. Check the provider receipt or failure before retrying.',
      },
      {
        id: 'booths',
        title: 'Booths',
        body: 'Review the booth list and scope for the selected campaign. Use available assignment controls and confirm the updated record.',
      },
      {
        id: 'workers',
        title: 'Workers',
        body: 'Check the campaign’s worker list and status. Use available assignment actions in the correct workspace.',
      },
      {
        id: 'ads',
        title: 'Advertisements',
        body: 'Review the recorded ads and status for this campaign. Where draft creation is available, save the draft and check its status before making any claim that an ad has been delivered.',
      },
      {
        id: 'whatsapp',
        title: 'Share to WhatsApp',
        body: 'Choose Chat or Status, write a message or attach a photo or video, then review. For text in a Chat, you can enter one mobile number with its country code. For a file, choose the recipient or My Status in WhatsApp. Copy any caption from the review before opening the share menu.',
      },
      {
        id: 'voice',
        title: 'Voice broadcast history',
        body: 'Open Voice to see broadcast records returned for the selected campaign. New voice calls are unavailable until live delivery can be verified.',
      },
    ],
  },
  issue_detail: {
    screenKey: 'issue_detail',
    titleKey: 'discovery.guides.issueDetail.title',
    title: 'Civic issue details',
    purpose: 'Read a civic issue’s report, evidence, recorded actions and discussion.',
    verifiedRoute: '/issue/[id]',
    entryRoute: '/dashboard',
    category: 'workflow',
    topics: [
      {
        id: 'status',
        title: 'Status and history',
        body: 'Check who recorded each action and when. Treat an authority’s acknowledgment as confirmed only when the record identifies that authority and action.',
      },
      {
        id: 'evidence',
        title: 'Evidence and support',
        body: 'Open evidence attachments and check their context. Use the support control to vote or remove your vote, and verify the updated selection.',
      },
      {
        id: 'comments',
        title: 'Comments and replies',
        body: 'Read the discussion and load more when offered. Add a comment, reply where shown, and open the menu on your own comment to edit or remove it.',
      },
      {
        id: 'report',
        title: 'Flag a problem',
        body: 'Use the available report control for content that breaks the rules. Identify the relevant reason and submit it through the form. Use the discussion for ordinary disagreement.',
      },
    ],
  },
  legislator_profile: {
    screenKey: 'legislator_profile',
    titleKey: 'discovery.guides.legislatorProfile.title',
    title: 'Legislator and candidate profile',
    purpose:
      'Read the selected representative or candidate’s biography and dated election disclosures.',
    verifiedRoute: '/legislator/[id]',
    entryRoute: '/parliament',
    category: 'workflow',
    topics: [
      {
        id: 'bio',
        title: 'Biography',
        body: 'Check the office, constituency, term and name before reading the profile. Open the source where listed.',
      },
      {
        id: 'assets',
        title: 'Assets and liabilities',
        body: 'Check the filing year and open its source. Read declared assets and liabilities as figures reported for the contest.',
      },
      {
        id: 'legal',
        title: 'Declared cases',
        body: 'Read any case entries and the filing date. Declared cases and convictions have different meanings. Refer to the source document for detail.',
      },
      {
        id: 'elections',
        title: 'Election history',
        body: 'Open available contest records and check the election year, seat and party at that time.',
      },
    ],
  },
  representative_profile: {
    screenKey: 'representative_profile',
    titleKey: 'discovery.guides.representativeProfile.title',
    title: 'Representative profile',
    purpose: 'Read the source-backed record for the selected local or civic representative.',
    verifiedRoute: '/representative/[id]',
    entryRoute: '/local-bodies',
    category: 'workflow',
    topics: [
      {
        id: 'record',
        title: 'Profile and source',
        body: 'Check office, location, election year and contact details. Open the published source to verify the record. Contact links appear when included.',
      },
      {
        id: 'correction',
        title: 'Suggest a correction or claim',
        body: 'Use the available correction or claim action for the selected identity. Include a source that identifies the same person and office.',
      },
    ],
  },
  representative_edit: {
    screenKey: 'representative_edit',
    titleKey: 'discovery.guides.representativeEdit.title',
    title: 'Suggest a representative correction',
    purpose:
      'Submit a source-backed correction to the reviewer queue for a specific representative.',
    verifiedRoute: '/representative/edit/[id]',
    entryRoute: '/local-bodies',
    category: 'workflow',
    topics: [
      {
        id: 'evidence',
        title: 'Enter the proposed change',
        body: 'Check the person, office and area on the form. Choose the fields to correct and add a link that verifies the change.',
      },
      {
        id: 'submit',
        title: 'Send for review',
        body: 'Review what you entered and submit. Check for the submission confirmation. The public record changes after an accepted correction is applied.',
      },
    ],
  },
  candidate_xray: {
    screenKey: 'candidate_xray',
    titleKey: 'discovery.guides.candidateXRay.title',
    title: 'Candidate disclosures',
    purpose:
      'Find disclosure records through the corresponding constituency and legislator profile.',
    verifiedRoute: '/candidate-xray/[id]',
    entryRoute: '/live-election',
    category: 'workflow',
    topics: [
      {
        id: 'records',
        title: 'Find the candidate record',
        body: 'Open Election Results, select the state, contest year and constituency, then open the candidate on the podium or history card.',
      },
      {
        id: 'disclosure',
        title: 'Read the profile',
        body: 'Use the biography, assets, legal and elections sections where present. Open the original filing to confirm details for that contest.',
      },
    ],
  },
  user_profile: {
    screenKey: 'user_profile',
    titleKey: 'discovery.guides.userProfile.title',
    title: 'Member profile',
    purpose:
      'See a member’s public information and interact with them according to their visibility settings.',
    verifiedRoute: '/user/[userId]',
    entryRoute: '/search',
    category: 'workflow',
    topics: [
      {
        id: 'read',
        title: 'Find a member’s published work',
        body: 'Tap the member byline from Feed, Shorts or Live. Switch between Posts, Shorts and Live to see published work. Open a public aspirant profile from the same Page when the member has one.',
      },
      {
        id: 'interact',
        title: 'Follow and message',
        body: 'Use Follow or Message where offered. A new conversation may start with a message request depending on the recipient’s settings.',
      },
      {
        id: 'manage',
        title: 'Your own profile',
        body: 'If this is your account, open Edit Profile to change identity, photo or discoverability. Review what becomes visible to other members.',
      },
    ],
  },
  personal_media: {
    screenKey: 'personal_media',
    titleKey: 'personalMedia.status',
    title: 'Profile media and Status',
    purpose: 'Edit the photo or video on your personal page, or share a Status for 24 hours.',
    verifiedRoute: '/personal-media',
    category: 'workflow',
    topics: [
      {
        id: 'photo',
        title: 'Set your profile media',
        body: 'Open your profile picture. Take a photo or record a video with your camera, or choose one from your device. Profile videos can be up to 15 seconds. Review the preview, choose who can see it and save.',
      },
      {
        id: 'status',
        title: 'Share a Status',
        body: 'Open Add status on My Page. Write a message, take a photo, record a video up to 60 seconds or choose media from your device. Review who can see it before sharing it for 24 hours.',
      },
      {
        id: 'audience',
        title: 'Choose who can see an update',
        body: 'Choose Everyone, Connections, Selected people or Only me. For Selected people, pick the people before you save. To withdraw the update early, use Remove update.',
      },
    ],
  },
  edit_profile: {
    screenKey: 'edit_profile',
    titleKey: 'discovery.guides.editProfile.title',
    title: 'Edit Profile',
    purpose: 'Update your personal profile and control whether people can find it.',
    verifiedRoute: '/edit-profile',
    category: 'workflow',
    topics: [
      {
        id: 'details',
        title: 'Name, photo and details',
        body: 'Update the visible profile fields and choose a photo you have permission to use. Check the preview and use Save.',
      },
      {
        id: 'search',
        title: 'Discoverability',
        body: 'Use the discoverability setting to control whether the People search includes your profile. Reopen your profile to check the saved setting.',
      },
    ],
  },
  auth_sign_in: {
    screenKey: 'auth_sign_in',
    titleKey: 'discovery.guides.auth.title',
    title: 'Sign in or create an account',
    purpose: 'Sign in to use account features or switch to create an account.',
    verifiedRoute: '/auth/sign-in',
    category: 'workflow',
    topics: [
      {
        id: 'sign_in',
        title: 'Sign in',
        body: 'Use the credentials for your Poligram account. If a field is rejected, check it before submitting again.',
      },
      {
        id: 'sign_up',
        title: 'Create an account',
        body: 'Switch to Sign up, complete the required fields and follow any confirmation shown. Contributor verification is a separate review after account creation.',
      },
    ],
  },
  onboarding: {
    screenKey: 'onboarding',
    titleKey: 'discovery.guides.onboarding.title',
    title: 'App setup',
    purpose:
      'Set up language and location preferences to make Poligram useful from the first visit.',
    verifiedRoute: '/onboarding',
    category: 'workflow',
    topics: [
      {
        id: 'language',
        title: 'Choose a language',
        body: 'Select your preferred app language. You can change it later without changing the language used to type comments or posts.',
      },
      {
        id: 'location',
        title: 'Choose your area',
        body: 'Set your state or home constituency where asked. You can browse other areas from the map or change your preference later.',
      },
      {
        id: 'continue',
        title: 'Finish setup',
        body: 'Confirm the final step to open the app. You can complete account or contributor actions later from Profile.',
      },
    ],
  },
  search: {
    screenKey: 'search',
    titleKey: 'discovery.guides.search.title',
    title: 'Search Poligram',
    purpose: 'Search Poligram for records, people and app destinations.',
    verifiedRoute: '/search',
    category: 'workflow',
    topics: [
      {
        id: 'query',
        title: 'Enter a name or topic',
        body: 'Type a name, constituency, party or feature. Use the result sections and any scope choices to narrow a search.',
      },
      {
        id: 'people',
        route: '/search?scope=people',
        title: 'Find people',
        body: 'Open the People results and choose a member to see their public profile. Members control whether they appear in People search.',
      },
      {
        id: 'routes',
        title: 'Open results and guides',
        body: 'Choose a result to open its record. For instructions such as how to attach a video or follow a promise, open Page Help and use the guide search.',
      },
    ],
  },
  ai_chat: {
    screenKey: 'ai_chat',
    titleKey: 'discovery.guides.aiChat.title',
    title: 'AI Assistant',
    purpose:
      'Ask about Indian politics, elections and government. You can ask about any state without changing the map.',
    verifiedRoute: '/ai-chat',
    category: 'workflow',
    topics: [
      {
        id: 'ask',
        title: 'Ask a question',
        body: 'Describe the subject and include the place or election year if relevant. Submit the question and wait for the response.',
      },
      {
        id: 'verify',
        title: 'Check citations',
        body: 'Read the referenced records where available. Treat generated explanations as assistance and confirm important claims with the original source.',
      },
      {
        id: 'access',
        title: 'Availability',
        body: 'If AI is unavailable or a limit is shown, use Search and the relevant official record while service is unavailable.',
      },
    ],
  },
  messages_index: {
    screenKey: 'messages_index',
    titleKey: 'discovery.guides.messages.title',
    title: 'Messages',
    purpose:
      'Open chats, review message requests or start a conversation with a discoverable member.',
    verifiedRoute: '/messages',
    category: 'workflow',
    topics: [
      {
        id: 'chats',
        title: 'Chats',
        body: 'Use Chats to open accepted conversations. Select a thread to read and reply. Pull down to refresh the inbox if needed.',
      },
      {
        id: 'requests',
        title: 'Requests',
        body: 'Open Requests to review incoming requests and any sent requests shown. Use Accept or Decline where offered before continuing a conversation.',
      },
      {
        id: 'new',
        title: 'New message',
        body: 'Use the new message control and search for a member. Choose the person carefully before typing the first message.',
      },
    ],
  },
  messages_thread: {
    screenKey: 'messages_thread',
    titleKey: 'discovery.guides.messageThread.title',
    title: 'Conversation',
    purpose: 'Read and reply in a one-to-one conversation.',
    verifiedRoute: '/messages/[conversationId]',
    entryRoute: '/messages',
    category: 'workflow',
    topics: [
      {
        id: 'send',
        title: 'Send a message',
        body: 'Type in the keyboard language you want, review the recipient, then tap Send. Check any pending or failed status before retrying.',
      },
      {
        id: 'request',
        title: 'Conversation request',
        body: 'Review the request and use the available accept, decline or cancel action. Sending back and forth depends on the current request status.',
      },
      {
        id: 'history',
        title: 'History and safety',
        body: 'Scroll back for older messages where loaded. Use the thread menu for the actions and safety controls shown for that conversation.',
      },
    ],
  },
  notifications: {
    screenKey: 'notifications',
    titleKey: 'discovery.guides.notifications.title',
    title: 'Notifications',
    purpose: 'Open alerts that belong to your Poligram account.',
    verifiedRoute: '/notifications',
    category: 'workflow',
    topics: [
      {
        id: 'inbox',
        title: 'Read and open notifications',
        body: 'Tap an alert to open the related record when available. Use the unread controls shown on the list to manage what you have read.',
      },
      {
        id: 'settings',
        title: 'Change notification settings',
        body: 'Open Notification Settings to choose which alerts you want, and check Android settings if push permissions are blocked.',
      },
      {
        id: 'unread',
        title: 'Unread alerts',
        body: 'Review unread items in your account. Open an item to inspect its destination and use the mark-read controls offered on the screen.',
      },
    ],
  },
  notification_settings: {
    screenKey: 'notification_settings',
    titleKey: 'discovery.guides.notificationSettings.title',
    title: 'Notification Settings',
    purpose: 'Manage the categories of alerts Poligram sends to your account and handset.',
    verifiedRoute: '/notification-settings',
    category: 'workflow',
    topics: [
      {
        id: 'preferences',
        title: 'Change preferences',
        body: 'Use the switches for the alert categories you want. Reopen the screen to check the saved choices.',
      },
      {
        id: 'device',
        title: 'Device permission',
        body: 'Use the system settings action if Android has disabled notifications. Account preferences and Android permission both affect delivery.',
      },
    ],
  },
  moderation: {
    screenKey: 'moderation',
    titleKey: 'discovery.guides.moderation.title',
    title: 'Moderation',
    purpose: 'Review queued reports from an account with moderation access.',
    verifiedRoute: '/moderation',
    category: 'workflow',
    topics: [
      {
        id: 'queue',
        title: 'Open the relevant queue',
        body: 'Select the report or submission and read the evidence, reported content and status. Leave a decision only for assigned or permitted work.',
      },
      {
        id: 'decision',
        title: 'Record a decision',
        body: 'Choose the available decision, add the required reason and confirm. Check that the queue reflects the submitted action.',
      },
    ],
  },
  reader: {
    screenKey: 'reader',
    titleKey: 'discovery.guides.reader.title',
    title: 'Article Reader',
    purpose: 'Read a story and check its source information in a focused view.',
    verifiedRoute: '/reader',
    entryRoute: '/(tabs)/news',
    category: 'workflow',
    topics: [
      {
        id: 'read',
        title: 'Read the article',
        body: 'Check the headline, publisher and publication date. Scroll through the text available in Reader.',
      },
      {
        id: 'publisher',
        title: 'Open the original',
        body: 'Use the publisher link for the complete article, updates or access requirements. Return to News to find related stories.',
      },
      {
        id: 'sharing',
        title: 'Save and share a story',
        body: 'Use the available bookmark or sharing controls to keep or send a link. Send the publisher’s link when the reader does not contain the full article.',
      },
    ],
  },
  party_directory: {
    screenKey: 'party_directory',
    titleKey: 'partyRegistry.title',
    title: 'Political Parties',
    purpose:
      'Search the political party registry using names, abbreviations and available local names.',
    verifiedRoute: '/parties',
    category: 'civic',
    topics: [
      {
        id: 'find',
        title: 'Find a party',
        body: 'Enter a name or abbreviation. Tap the matching registry record and confirm its identity before using it for a declaration or starting a claim.',
      },
      {
        id: 'pages',
        title: 'Open a verified Page',
        body: 'Where the party has a verified Page, open the record to see Page activity and follow options. The registry remains available when no Page has been claimed.',
      },
    ],
  },
  party_profile: {
    screenKey: 'party_profile',
    titleKey: 'partyRegistry.openParty',
    title: 'Political party profile',
    purpose:
      'Read a party’s registry profile and use the controls available for its official Page.',
    verifiedRoute: '/parties/[id]',
    entryRoute: '/parties',
    category: 'workflow',
    topics: [
      {
        id: 'evidence',
        title: 'About and evidence',
        body: 'Open the party’s details, any election record and source links. Check dates and the publisher before quoting a historical fact.',
      },
      {
        id: 'follow',
        title: 'Follow a Page',
        body: 'Follow or unfollow when that party has a verified Page. Following changes what you can see in Following and is independent of affiliation.',
      },
      {
        id: 'affiliation',
        title: 'Declare or clear affiliation',
        body: 'Open the affiliation section to declare one party, choose public or private visibility, or clear the declaration. You can follow other party Pages regardless of this choice.',
      },
      {
        id: 'management',
        title: 'Claim and manage an official Page',
        body: 'Open management to submit evidence for a claim if eligible. Approved owners can assign or revoke roles from the team controls. Publish as the Page only if your assigned role permits it.',
      },
      {
        id: 'claim',
        title: 'Claim evidence',
        body: 'Provide a source showing your authority to manage the same party named in the registry. Add an explanation for the reviewer, submit once and check the claim status.',
      },
    ],
  },
  party_review: {
    screenKey: 'party_review',
    titleKey: 'partyRegistry.review',
    title: 'Official Page claim review',
    purpose: 'Review evidence for official party Page claims with the authorized reviewer account.',
    verifiedRoute: '/parties/review',
    category: 'workflow',
    topics: [
      {
        id: 'evidence',
        title: 'Check the claimant and evidence',
        body: 'Open a claim, then open its evidence link. Verify both the registry identity and the claimant’s authority to manage this party Page.',
      },
      {
        id: 'decision',
        title: 'Record the decision',
        body: 'Choose the available review outcome, enter the required reason and save. Confirm that the claim’s status changed before processing another.',
      },
    ],
  },
  invite: {
    screenKey: 'invite',
    titleKey: 'invite.title',
    title: 'Invite friends',
    purpose: 'Invite someone through your own messaging or sharing app.',
    verifiedRoute: '/invite',
    category: 'workflow',
    topics: [
      {
        id: 'text',
        title: 'Text a contact',
        body: 'Tap Text a contact, choose a recipient in Messages, review the draft invitation and send when ready.',
      },
      {
        id: 'share',
        title: 'Share the invitation link',
        body: 'Use Share invite link to choose another app. The recipient can open the invitation and see the destination offered for this environment.',
      },
    ],
  },
  welcome: {
    screenKey: 'welcome',
    titleKey: 'invite.welcome',
    title: 'Welcome to Poligram',
    purpose: 'Choose how you want to enter Poligram.',
    verifiedRoute: '/welcome',
    category: 'workflow',
    topics: [
      {
        id: 'account',
        title: 'Create an account or sign in',
        body: 'Use Create account for a new Poligram account or Sign in for an existing one. Follow the confirmation shown on the form.',
      },
      {
        id: 'browse',
        title: 'Browse first',
        body: 'Use the browse option to explore public content when offered. Sign in when you want to follow, message or post.',
      },
    ],
  },
};
