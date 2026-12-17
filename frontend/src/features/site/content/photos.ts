// Next.js image quality for site photos; must be listed in images.qualities in next.config.ts.
export const PHOTO_QUALITY = 90;

/** A photo of the clinic itself, owned by the clinic, so it needs no credit. */
export interface ClinicPhoto {
  src: string;
  alt: string;
  caption?: string;
}

// The home page's opening photo; kept out of CLINIC so the gallery does not show the reception twice.
export const HOME_HERO: ClinicPhoto = {
  src: "/site/photos/clinic/ISDH5753-scaled.jpg",
  alt: "The iSmile Dental Home reception, with the clinic's name on a timber-slat wall above the front desk",
};

// The clinic's own photos (public/site/photos/clinic/); every entry also appears in the home page gallery, in this order.
export const CLINIC = {
  reception: {
    src: "/site/photos/clinic/reception-desk.jpg",
    alt: "The iSmile Dental Home reception desk in front of a timber-slat wall with the clinic's name",
    caption: "Reception",
  },
  waitingArea: {
    src: "/site/photos/clinic/waiting-area.jpg",
    alt: "The waiting area, with a sofa, chairs and framed certificates on a blue wall",
    caption: "Waiting area",
  },
  lounge: {
    src: "/site/photos/clinic/ISDH_5769-scaled.jpg",
    alt: "A hallway lounge with a long black bench, a wall mirror and a timber floor",
    caption: "Lounge",
  },
  certificates: {
    src: "/site/photos/clinic/ISDH_5806-scaled.jpg",
    alt: "A grey wall lined with the dentists’ framed certificates and diplomas",
    caption: "Our credentials",
  },
  treatmentRoom: {
    src: "/site/photos/clinic/treatment-room-1.jpg",
    alt: "A treatment room with a blue dental chair, cabinets and a monitor",
    caption: "Treatment room",
  },
  treatmentRoomTwo: {
    src: "/site/photos/clinic/treatment-room-2.jpg",
    alt: "A second treatment room with a dental chair beside a framed painting",
    caption: "Treatment room",
  },
  treatmentRoomThree: {
    src: "/site/photos/clinic/ISDH_5778-scaled.jpg",
    alt: "Two treatment chairs on either side of a turquoise pillar and a counter with dental models",
    caption: "Treatment rooms",
  },
  treatmentRoomFour: {
    src: "/site/photos/clinic/ISDH_5786-scaled.jpg",
    alt: "A bright treatment room with a light-blue dental chair, timber cabinets and a monitor",
    caption: "Treatment room",
  },
  treatmentRoomFive: {
    src: "/site/photos/clinic/ISDH_5799-scaled.jpg",
    alt: "A treatment room with a light-blue dental chair under a curved, lit ceiling",
    caption: "Treatment room",
  },
  privateRoom: {
    src: "/site/photos/clinic/ISDH_5803-scaled.jpg",
    alt: "A private treatment room with a light-blue dental chair against a lit timber-slat wall",
    caption: "Private treatment room",
  },
  xray: {
    src: "/site/photos/clinic/ISDH_5824-scaled.jpg",
    alt: "A panoramic dental X-ray machine beside a computer showing a full-mouth X-ray",
    caption: "Digital X-ray",
  },
  xrayCloseup: {
    src: "/site/photos/clinic/ISDH_5825-scaled.jpg",
    alt: "Close-up of the panoramic X-ray machine with its chin rest and handles",
    caption: "Panoramic X-ray",
  },
  scanner: {
    src: "/site/photos/clinic/ISDH_5829-scaled.jpg",
    alt: "A digital X-ray plate scanner on a counter",
    caption: "X-ray plate scanner",
  },
  sterilizers: {
    src: "/site/photos/clinic/ISDH_5830-scaled.jpg",
    alt: "Two autoclave sterilizers side by side on a counter",
    caption: "Sterilization",
  },
  aguinaldoBust: {
    src: "/site/photos/clinic/ISDH_5819-scaled.jpg",
    alt: "A bust of Gen. Emilio F. Aguinaldo, the first President of the Philippines, on a timber stand with a name plaque",
    caption: "Gen. Emilio Aguinaldo bust",
  },
} satisfies Record<string, ClinicPhoto>;

export const CLINIC_PHOTOS: ClinicPhoto[] = Object.values(CLINIC);

// The clinic's own tour video, shown on the About page: an enhanced 1080p copy for large screens, the lighter 720p original elsewhere; the poster is a still from 0:05.
export const CLINIC_TOUR = {
  srcLarge: "/site/videos/clinic-tour-1080.mp4",
  largeMedia: "(min-width: 1024px)",
  src: "/site/videos/clinic-tour.mp4",
  poster: "/site/videos/clinic-tour-poster.jpg",
  caption: "A one-minute tour: our team, reception, treatment rooms and imaging equipment.",
};

// The clinic's wall of certificates, awards and memberships (public/site/photos/accomplishments/), shown on the About page.
export const ACCOMPLISHMENTS: ClinicPhoto[] = [
  {
    src: "/site/photos/accomplishments/accomplishments.jpg",
    alt: "A wall of framed dental certificates, fellowships and awards at iSmile Dental Home",
    caption: "Certificates, fellowships and awards",
  },
  {
    src: "/site/photos/accomplishments/accomplishments2.jpg",
    alt: "A framed American Academy of Pediatric Dentistry membership certificate among other credentials",
    caption: "American Academy of Pediatric Dentistry",
  },
  {
    src: "/site/photos/accomplishments/accomplishments3.jpg",
    alt: "A framed North East Regional Board of Dental Examiners certificate from 1998 among other credentials",
    caption: "North East Regional Board of Dental Examiners",
  },
];

// Home page "The practice" photos (public/site/photos/care_team/); their source and licence must be confirmed before launch.
export const CARE_TEAM = {
  team: {
    src: "/site/photos/care_team/care team.jpg",
    alt: "A care team in white coats and scrubs stacking their hands together",
  },
  operation: {
    src: "/site/photos/care_team/operation.jpg",
    alt: "A dentist and an assistant in white uniforms treating a patient in a bright treatment room",
  },
  smile: {
    src: "/site/photos/care_team/smile.jpg",
    alt: "A patient smiling into a hand mirror while a dentist holds up a tooth shade guide",
  },
  checkup: {
    src: "/site/photos/care_team/Smileeee.jpg",
    alt: "A smiling patient in the dental chair while a dentist holds a mouth mirror and probe",
  },
};

// Openly licensed stock photos for what the clinic has no photo of yet (its team at work); credits are shown on /credits.
export interface Photo {
  src: string;
  alt: string;
  credit: { title: string; creator: string; license: string; licenseUrl: string; sourceUrl: string };
}

const CC_BY_2 = { license: "CC BY 2.0", licenseUrl: "https://creativecommons.org/licenses/by/2.0/" };

export const PHOTOS = {
  procedureCloseup: {
    src: "/site/photos/dental-procedure-closeup.jpg",
    alt: "Close-up of a dentist carefully examining a patient's teeth",
    credit: { title: "SilviaAtWork", creator: "Conor Lawless", ...CC_BY_2, sourceUrl: "https://www.flickr.com/photos/15489034@N00/1572262745" },
  },
} satisfies Record<string, Photo>;
