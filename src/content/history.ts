/** The history as published by the seminary. One typing error was corrected: "In About 2001 years ago". */
export const historySections: { title: string; paragraphs: string[] }[] = [
  {
    title: "Early Beginnings",
    paragraphs: [
      "CBTS, as it is commonly called today, started in 1947 in Belo. Missionaries from the North American Baptist denomination were organizing churches at the time and saw the need to train pastors to serve in these churches. So CBTS was established. The first student body was comprised of fourteen part-time students. Rev. Don S. Ganstom was appointed as the first principal-teacher, assisted by Rev. Stephen N. Nteff and Mrs. Lois Ahrens. Clearly from the beginning the hand of the Lord was upon this educational enterprise. The student body continued to grow steadily.",
      "After three years of existence, CBTS was moved to Mbem in 1950. The student body continued to grow to 28 students. The growth of the school also made imperative the appointment of part-time teachers. Missionaries took turns to go to Mbem and teach for a month or more. In 1954 after considering many things, including future expansion, the school was moved to Ndu with 41 students. As the school expanded its programs, dormitories and staff quarters were constructed. During the time of 1954-1959 classes were held in temporary buildings.",
    ],
  },
  {
    title: "Changes of Name",
    paragraphs: [
      "In 1954, when the school was moved from Mbem to Ndu, the name was changed from Cameroon Baptist Mission Bible School to Baptist Bible Training Centre, Ndu. In 1973, it was again changed, but retaining the former initials, to Baptist Bible Training College to indicate its secondary level status. Then in 1983 the name was changed to Cameroon Baptist Theological Seminary, this time to show its status as a degree-offering institution. Following this change of status, in 1988 the title for the position of Principal was changed to that of President.",
    ],
  },
  {
    title: "Buildings",
    paragraphs: [
      "Between 1960 and 1972 under the leadership of Rev. Elmer C. Strauss, plans were made for the construction of new classrooms, a library/office building, and a chapel. North American Baptist churches financed these buildings. Later in 1981 an extension was added to the library, turning the old library into a reading room and making a new book stacks area and offices for the library. This was followed by some renovation of the main single students’ dormitory into several smaller room units and the building of three more adequate staff houses. Since then two rooms have been added to the library, a conference room on the eastern side and two classrooms on the western side of the building. One of the rooms on the western side now serves as the Digital Library. In 1998, The Baptist World Alliance donated funds for the construction of another extension, on the western side of the main library. This is still in the process of being furnished. The churches of the NAB provided funds for the reading tables of this extension.",
      "In 1985 a school for teaching missionary children (CAN) was built. In 1996 it was remodeled and made into a building for the Women’s Ministries Department, with office and classroom space, a conference room, a small sewing room, and modern kitchen facility for domestic science classes. During 1995-1996, a Child Care Centre was built. The Bethlehem Baptist Church of Minneapolis, USA also donated funds for the storey building (the Bethlehem Complex), which now provides enough space for offices, the Wycliffe Hall, and fourteen classrooms.",
    ],
  },
  {
    title: "Extension to Kumba",
    paragraphs: [
      "While the seminary continued to develop at Ndu, a need arose for a second centre on the coast. In about 2001, the plan to open an extension center of the seminary in Kumba came up. Most of the attempts in this light proved futile until the Lord blessed the efforts of Ma Alma Henderson, the wife of the former missionary to Kumba. A donation was made to that effect with the purpose of beginning the seminary. This Seminary, at the time called the Cameroon Baptist Seminary, Kumba came as an answer to the need for more coastal pastors to be involved in the ministry, especially given the distance to Ndu.",
    ],
  },
];

/** The seminary's moves, in order. Used for the route on the home page. */
export const historyMilestones = [
  { year: "1947", place: "Belo", text: "The school opens with fourteen part-time students." },
  { year: "1950", place: "Mbem", text: "It moves and grows to 28 students, with missionaries taking turns to teach." },
  { year: "1954", place: "Ndu", text: "It settles in Ndu with 41 students and room to expand." },
  { year: "About 2001", place: "Kumba", text: "A second centre is planned nearer the coast, to train more coastal pastors." },
] as const;

export type Leader = { name: string; start: number; end: number | null };

export const presidents: Leader[] = [
  { name: "Rev. Dr Wose Paul Mokake", start: 2001, end: 2004 },
  { name: "Rev. Mbzibui Emmanuel Cheng", start: 2004, end: 2005 },
  { name: "Rev. Dr Nditemeh M. Charlemagne", start: 2005, end: 2008 },
  { name: "Rev. Dr Bapmu Patrick Serim", start: 2008, end: 2011 },
  { name: "Rev. Dr Lobe Bernard Metombe", start: 2011, end: 2016 },
  { name: "Rev. Dr Ndeley Samuel Etonge", start: 2016, end: 2017 },
  { name: "Rev. Ebot Arrey", start: 2017, end: 2018 },
  { name: "Rev. Shu Azieh Ndasah", start: 2018, end: 2025 },
  { name: "Chubuin Collins Kabeleh (PhD)", start: 2025, end: null },
];
