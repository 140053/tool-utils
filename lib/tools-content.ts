// Single source for tool names, descriptions, instructions and guided-tour steps.
// The sidebar, the overview page, the instruction panels and the tours all read from here.

export type ToolId =
  | "qr" | "barcode" | "pdf" | "signature"
  | "formulation" | "feed" | "sensory" | "designs" | "recovery" | "cost" | "consumer" | "plate";

export type ResearchId = Exclude<ToolId, "qr" | "barcode" | "pdf" | "signature">;
export type GroupId = "utilities" | "research";

export interface TourStepDef {
  /** CSS selector, or "body" with placement "center" for a step without a target */
  target: string;
  title: string;
  body: string;
  placement?: "top" | "bottom" | "left" | "right" | "center";
}

export interface ToolDef {
  id: ToolId;
  group: GroupId;
  path: string;
  name: string;
  /** One sentence, shown in lists and under the page title */
  summary: string;
  /** What the tool is for */
  about: string;
  /** Numbered instructions, in order */
  steps: string[];
  /** Limits, requirements and cautions */
  notes: string[];
  tour: TourStepDef[];
}

// Selectors that exist on every tool page (see ToolPage: the tool sits inside .tool-area).
const INPUTS = ".tool-area .panel";
const RESULT = ".tool-area .grid > .panel:nth-child(2)";
const SEG = ".tool-area .seg";
const PREVIEW = ".tool-area .preview";
const EXPORT = ".tool-area .preview .actions";
const COMP = ".tool-area .comp";

const compStep: TourStepDef = {
  target: COMP,
  title: "Computation",
  body: "Open Computation to read each calculation with your numbers filled in, then download it as a PDF.",
  placement: "top",
};

const TOOL_LIST: ToolDef[] = [
  /* ------------------------------------------------------------ Utilities */
  {
    id: "qr",
    group: "utilities",
    path: "/qr",
    name: "QR code",
    summary: "Make a QR code for text, a web address or Wi-Fi login details and save it as PNG or SVG.",
    about:
      "A QR code lets a phone open a link or join a Wi-Fi network without typing. Good fits are links to the catalog or a form, and Wi-Fi notices at the service desk.",
    steps: [
      "Choose a template: Text, Website or WiFi.",
      "Enter the content. For a website you can leave out https://; the tool adds it. For WiFi, enter the network name, choose the encryption type and enter the password.",
      "Under Options, set the size (128 to 640 px), the error correction level and the two colors.",
      "Scan the preview with a phone to confirm it opens the right thing.",
      "Download a PNG for documents and slides, or an SVG for print layouts that need sharp edges at any size.",
    ],
    notes: [
      "Higher error correction keeps the code readable when part of it is scratched or covered, but it makes the pattern denser.",
      "Keep strong contrast between the foreground and background colors. Scanners struggle with pale foregrounds and with light-on-dark codes.",
      "A WiFi code stores the password in the code itself. Anyone who scans it can read the password, so display it only where that is acceptable.",
    ],
    tour: [
      { target: SEG, title: "Template", body: "Choose what the code contains: plain text, a website address or Wi-Fi login details." },
      { target: INPUTS, title: "Content and options", body: "Type the content, then set size, error correction and colors under Options. Higher error correction survives more damage and produces a denser pattern.", placement: "right" },
      { target: PREVIEW, title: "Preview", body: "The code redraws as you type. Scan it with a phone before you print or publish it.", placement: "left" },
      { target: EXPORT, title: "Download", body: "PNG suits documents and slides. SVG stays sharp at any size, which suits posters and print layouts.", placement: "top" },
    ],
  },
  {
    id: "barcode",
    group: "utilities",
    path: "/barcode",
    name: "Barcode",
    summary: "Create barcodes in ten formats, including Code 128, Code 39 and EAN-13, and save them as PNG or SVG.",
    about:
      "Libraries often use Code 39, Code 128 or Codabar for item and patron numbers, and EAN or UPC for products. Match the format your scanner and library system expect.",
    steps: [
      "Choose a barcode type. The note under the menu states which characters and lengths it accepts.",
      "Enter the value. A red message appears if the value does not fit the chosen type.",
      "Set the bar width, height, margin, text size and colors. Untick the text option to hide the number under the bars.",
      "Download a PNG for documents or an SVG for print layouts.",
      "Print a test and scan it before you produce a full sheet of labels.",
    ],
    notes: [
      "EAN-13 takes 12 or 13 digits, and the check digit is added for you when you enter 12. Code 39 takes uppercase letters, digits and a few symbols.",
      "Use dark bars on a light background. Inverted or low-contrast barcodes often fail to scan.",
      "Changing the type loads a sample value for that type. Enter your own value afterwards.",
    ],
    tour: [
      { target: ".tool-area select", title: "Barcode type", body: "Each type accepts different characters and lengths. The note under the menu states the rule; EAN-13, for example, takes 12 or 13 digits.", placement: "right" },
      { target: INPUTS, title: "Value and options", body: "Enter the value, then adjust bar width, height, margin and colors. An error message appears if the value does not fit the type.", placement: "right" },
      { target: PREVIEW, title: "Preview", body: "The barcode updates as you change the value or the options.", placement: "left" },
      { target: EXPORT, title: "Download", body: "PNG is ready for documents. SVG keeps the bars crisp when you enlarge the label.", placement: "top" },
    ],
  },
  {
    id: "pdf",
    group: "utilities",
    path: "/pdf",
    name: "Organize PDF",
    summary: "Reorder, rotate, duplicate, delete and add pages in a PDF, then download the new file.",
    about:
      "Use it to fix a scan that came out in the wrong order, drop pages you do not need, or insert a blank page before printing. The file is read in your browser and is not uploaded.",
    steps: [
      "Select a PDF, or drop one on the box. Files up to 100 MB and 500 pages are accepted.",
      "Wait for the page cards to appear. Each card shows a thumbnail and the original page number.",
      "Drag cards into the order you want, or use the arrow buttons on a card to move a page one place earlier or later.",
      "Rotate a page left or right, duplicate it, or delete it with the cross in the card's corner.",
      "Use the toolbar to add a blank page, reverse the whole order, reset all changes or choose another file.",
      "Select Download PDF. The new file contains the pages in the order shown on screen.",
    ],
    notes: [
      "Reset returns the cards to the original order and rotation, restores deleted pages and removes blank pages you added.",
      "Password-protected or damaged PDFs do not open. When a file fails, a message explains why; for a protected file, remove the password first.",
      "Large files take a moment to render thumbnails. The download uses the original pages, not the thumbnails.",
    ],
    tour: [
      { target: ".tool-area .dropzone", title: "Select a file", body: "Click to choose a PDF or drop one here. Files up to 100 MB and 500 pages are accepted, and nothing is uploaded.", placement: "bottom" },
      { target: "body", title: "After a PDF opens", body: "Pages appear as cards that you can drag into a new order. Each card can be moved earlier or later, rotated, duplicated or deleted. The toolbar above the cards adds a blank page, reverses the order, resets your changes and downloads the new PDF.", placement: "center" },
    ],
  },
  {
    id: "signature",
    group: "utilities",
    path: "/signature",
    name: "E-signature",
    summary: "Draw or type a signature and save it as a cropped PNG or SVG with a transparent background.",
    about:
      "The result is an image of your signature that you can place on documents. It is not a certified digital signature, which requires a signing service.",
    steps: [
      "Choose Draw or Type.",
      "To draw, sign on the pad with a mouse, finger or stylus. Use Undo to remove the last stroke or Clear to start again, and set the pen thickness with the slider.",
      "To type, enter your name, choose a style and set the size.",
      "Pick an ink color. Tick White background if you want a solid background; otherwise it stays transparent.",
      "Download a PNG or an SVG, or copy the image and paste it into a document.",
    ],
    notes: [
      "The image is cropped to the signature with a small margin, so it drops into a document without extra white space.",
      "Typed styles use fonts that are installed on your device, so they can look different on another computer. Export the PNG or SVG to keep the look fixed.",
      "Copying the image needs a browser that supports image clipboard access. If it does not, use the PNG download.",
    ],
    tour: [
      { target: SEG, title: "Draw or type", body: "Draw with a mouse, finger or stylus, or type your name and choose a style." },
      { target: ".tool-area .sig-pad", title: "Signing pad", body: "Sign above the dashed line. Undo removes the last stroke and Clear starts over. Pen thickness is set below the pad.", placement: "right" },
      { target: ".tool-area .sig-inks", title: "Ink", body: "Choose a preset color or pick your own. The PNG has a transparent background unless you tick White background.", placement: "right" },
      { target: EXPORT, title: "Export", body: "Download a PNG cropped to the signature, download an SVG, or copy the image and paste it into a document.", placement: "top" },
    ],
  },

  /* ------------------------------------------------------------ Research tools */
  {
    id: "formulation",
    group: "research",
    path: "/research/formulation",
    name: "Ingredient formulation",
    summary: "Convert ingredient percentages into grams for a batch of any size.",
    about:
      "A formulation lists each ingredient as a percentage of the total mix. This tool turns those percentages into weights and checks that they add up to 100.",
    steps: [
      "Set the total batch weight in grams with the slider or the number box.",
      "Enter each ingredient's name and its percentage of the mix. Use Add ingredient for more rows.",
      "Check the total at the bottom of the result. A warning appears if the percentages do not add up to 100.",
      "Read the grams for each ingredient in the result table.",
      "Open Computation to see each calculation written out, and download it as a PDF.",
    ],
    notes: [
      "The batch weight is the weight of the mixture before cooking. Cooked weight is lower; use Yield and recovery for that.",
      "Example: a 900 g batch at 50%, 47% and 3% gives 450 g, 423 g and 27 g.",
    ],
    tour: [
      { target: INPUTS, title: "Batch and ingredients", body: "Set the batch weight, then enter each ingredient's percentage of the mix. Sliders and number boxes stay in sync.", placement: "right" },
      { target: RESULT, title: "Grams per ingredient", body: "The table converts each percentage to grams. A warning appears when the percentages do not add up to 100.", placement: "left" },
      compStep,
    ],
  },
  {
    id: "feed",
    group: "research",
    path: "/research/feed",
    name: "Feed formulation",
    summary: "Balance a ration with the Pearson square or by trial and error, and check it against nutrient targets.",
    about:
      "The Pearson square finds the mix of two feeds that reaches a target for one nutrient, such as crude protein. Trial and error handles rations with many ingredients and several nutrients at once.",
    steps: [
      "Choose a method: Pearson Square or Trial-and-Error.",
      "Pearson square: choose the nutrient, name two feeds and set their nutrient levels, then set a target that lies between the two levels.",
      "Read the parts, the percentage and the kilograms of each feed. The check line confirms that the blend reaches the target.",
      "Trial and error: enter an inclusion percentage for each ingredient and its CP, ME, CF, Ca and P values from your own composition table.",
      "Enter minimum and maximum targets where you have them. The status row shows OK, Low or High for each nutrient.",
      "Open Computation to see the working, and download it as a PDF.",
    ],
    notes: [
      "The tool has no ingredient database. Copy nutrient values from the feed composition table you work from.",
      "A Pearson square balances one nutrient between two feeds. To use more feeds, blend some of them first and enter that blend as one feed.",
      "With Keep total at 100% ticked, moving one ingredient's slider rescales the others in proportion.",
      "There is no least-cost solver. Cost per kg is calculated from the prices you enter.",
    ],
    tour: [
      { target: SEG, title: "Method", body: "The Pearson square balances one nutrient between two feeds. Trial and error checks several nutrients in a ration you build yourself." },
      { target: INPUTS, title: "Inputs", body: "For the Pearson square, choose the nutrient, name two feeds and set their levels and the target. For trial and error, enter inclusion percentages and nutrient values for each ingredient.", placement: "right" },
      { target: RESULT, title: "Result", body: "The square shows the parts and percentage of each feed, with a check that the blend reaches the target.", placement: "left" },
      compStep,
    ],
  },
  {
    id: "sensory",
    group: "research",
    path: "/research/sensory",
    name: "Sensory and ANOVA",
    summary: "Find treatment means and run a one-way ANOVA for a completely randomized design.",
    about:
      "Sensory panels give each treatment a score from every panelist. This tool averages the scores and tests whether the treatment means differ by more than the variation between panelists.",
    steps: [
      "Enter the treatment names, separated by commas, in the same order as your columns.",
      "Choose how to enter data. From totals takes each treatment's column total, the number of panelists per treatment and the sum of all squared scores. Raw scores takes the full table, one panelist per row and one treatment per column.",
      "Read the means and the ANOVA table: degrees of freedom, sums of squares, mean squares and F.",
      "Compare the computed F with the tabular F at 5% and 1%. If it is larger, the treatment effect is significant at that level.",
      "Open Computation to see the working, and download it as a PDF.",
    ],
    notes: [
      "Every treatment needs the same number of observations.",
      "Load thesis color example fills the form with the color table from the thesis, which is a quick way to check that you are entering data correctly.",
      "A significant F says that at least one mean differs, not which one. Duncan's multiple range test is not included.",
    ],
    tour: [
      { target: SEG, title: "Input mode", body: "From totals needs each treatment's column total, the panelists per treatment and the sum of squared scores. Raw scores takes the whole table." },
      { target: INPUTS, title: "Treatments and data", body: "Name the treatments in column order, then enter the data. Load thesis color example fills in the thesis figures so you can see how it works.", placement: "right" },
      { target: RESULT, title: "ANOVA table", body: "If the computed F exceeds the tabular F at 5% or 1%, the treatment effect is significant at that level.", placement: "left" },
      compStep,
    ],
  },
  {
    id: "designs",
    group: "research",
    path: "/research/designs",
    name: "ANOVA designs",
    summary: "Run ANOVA for CRD, randomized complete block, Latin square and two-factor factorial experiments.",
    about:
      "The design is how treatments were assigned to experimental units. The right ANOVA depends on it, because blocks, rows and columns take variation out of the error term.",
    steps: [
      "Choose the design that matches how the experiment was run. The line under the buttons says when each one applies.",
      "CRD: use the same inputs as Sensory and ANOVA.",
      "RCBD: enter one block per row and one treatment per column, with exactly one value in each cell.",
      "Latin square: enter an n by n grid of values and an n by n grid of treatment labels. Each treatment must appear once in every row and every column.",
      "Factorial: enter one observation per line as factor A, factor B, value. A first line with text names the factors.",
      "Read the ANOVA table and the marked significance. Open Computation to see the working, and download it as a PDF.",
    ],
    notes: [
      "A factorial needs the same number of replicates, at least two, in every combination of A and B.",
      "Latin square needs at least three treatments. The tool reports which row or column breaks the layout rule.",
      "Load sample fills the form with illustrative numbers so you can see the expected layout. Replace them with your data.",
      "Not covered: unbalanced factorials, three or more factors, and missing values in blocks.",
    ],
    tour: [
      { target: SEG, title: "Design", body: "Pick CRD, RCBD, Latin square or Factorial to match how the experiment was run. The line below the buttons says when each applies." },
      { target: INPUTS, title: "Data entry", body: "Each design takes data in its own shape: RCBD as blocks by treatments, a Latin square as a value grid plus a label grid, a factorial as three columns.", placement: "right" },
      { target: RESULT, title: "ANOVA table", body: "Each source of variation has its own F test, marked * at 5%, ** at 1% or ns when not significant.", placement: "left" },
      compStep,
    ],
  },
  {
    id: "recovery",
    group: "research",
    path: "/research/recovery",
    name: "Yield and recovery",
    summary: "Work out cooking recovery and weight loss from the original and processed weights.",
    about:
      "Cooking recovery compares the weight of the finished product with the weight of the mixture you started with. It shows how much product remains after heating and handling.",
    steps: [
      "Enter the weight of the original mixture in grams.",
      "Enter the processed weight for each treatment. Rename the rows to match your treatments, and add more with Add treatment.",
      "Read the weight loss and the recovery percentage in the result table.",
      "Open Computation to see each division written out, and download it as a PDF.",
    ],
    notes: [
      "Recovery is processed weight divided by original weight, times 100.",
      "The weight loss may include water that evaporated and product lost in handling. The numbers cannot separate the two.",
    ],
    tour: [
      { target: INPUTS, title: "Weights", body: "Enter the weight of the original mixture, then the processed weight for each treatment.", placement: "right" },
      { target: RESULT, title: "Recovery", body: "Recovery is processed weight divided by original weight, times 100. The loss column shows the difference in grams.", placement: "left" },
      compStep,
    ],
  },
  {
    id: "cost",
    group: "research",
    path: "/research/cost",
    name: "Production cost",
    summary: "Total the cost of a batch from ingredient prices, amounts used and indirect expenses.",
    about:
      "Ingredients are bought in packs but used in smaller amounts, so each one is costed in proportion to the amount used. Indirect costs such as packaging and transport are added on top.",
    steps: [
      "For each ingredient, enter the pack price, the pack size in grams and the amount used in the batch.",
      "Enter indirect costs, such as cups and transportation, in the list below the ingredients.",
      "To get a cost per unit, enter the number of saleable units, for example bottles filled.",
      "Read the cost of each ingredient, the two subtotals and the total production cost.",
      "Open Computation to see the working, and download it as a PDF.",
    ],
    notes: [
      "Ingredient cost is pack price multiplied by amount used, divided by pack size.",
      "The total is the cost of the whole batch. It is a cost per bottle or per gram only when you divide by the units or the weight produced.",
      "The tool does not set a selling price.",
    ],
    tour: [
      { target: INPUTS, title: "Costs", body: "For each ingredient enter the pack price, the pack size and the amount used. Add indirect costs such as packaging and transport.", placement: "right" },
      { target: RESULT, title: "Totals", body: "Ingredient cost is prorated from the pack price. Enter the number of saleable units to see a cost per unit.", placement: "left" },
      compStep,
    ],
  },
  {
    id: "consumer",
    group: "research",
    path: "/research/consumer",
    name: "Consumer preference",
    summary: "Turn preference counts from two respondent groups into percentages.",
    about:
      "A consumer test often splits respondents into groups, such as college and high-school students. This tool converts the counts for each treatment into percentages for each group and for both groups together.",
    steps: [
      "Enter how many respondents are in each group.",
      "Enter, for each treatment, how many respondents in each group gave it the rank you are tabulating, for example most preferred.",
      "Read the percentage for each group and the overall percentage.",
      "Open Computation to see the working, and download it as a PDF.",
    ],
    notes: [
      "Each group percentage is the count divided by that group's respondents. The overall percentage divides the combined count by the combined total.",
      "Tabulate one rank at a time. To cover several ranks, run the tool once per rank.",
    ],
    tour: [
      { target: INPUTS, title: "Respondents and counts", body: "Enter how many respondents are in each group, then how many chose each treatment at the rank you are tabulating.", placement: "right" },
      { target: RESULT, title: "Percentages", body: "Each percentage is a count divided by its group's respondents. The overall column pools both groups.", placement: "left" },
      compStep,
    ],
  },
  {
    id: "plate",
    group: "research",
    path: "/research/plate",
    name: "Plate count",
    summary: "Estimate colony-forming units per millilitre from a plate count, a dilution and the volume plated.",
    about:
      "An aerobic plate count estimates the number of living microorganisms in a sample. You count colonies on a plate and correct for how much the sample was diluted and how much was spread.",
    steps: [
      "Enter the number of colonies you counted.",
      "Enter the dilution as an exponent. For a 10⁻³ dilution, enter 3.",
      "Enter the volume plated in millilitres.",
      "Read the result in CFU per mL, in scientific and plain notation.",
      "Open Computation to see the substitution, and download it as a PDF.",
    ],
    notes: [
      "Use a plate in the countable range, usually 25 to 250 colonies.",
      "The tool handles one plate. Report counts with your laboratory's method, replicate plates and units.",
    ],
    tour: [
      { target: INPUTS, title: "Plate data", body: "Enter the colonies counted, the dilution as an exponent (3 for a 10⁻³ dilution) and the volume plated in millilitres.", placement: "right" },
      { target: RESULT, title: "CFU per mL", body: "The estimate is colonies times the dilution factor, divided by the volume plated.", placement: "left" },
      compStep,
    ],
  },
];

export const TOOLS: ToolDef[] = TOOL_LIST;

export const TOOLS_BY_ID = Object.fromEntries(TOOL_LIST.map((t) => [t.id, t])) as Record<ToolId, ToolDef>;

export const RESEARCH_IDS = TOOL_LIST.filter((t) => t.group === "research").map((t) => t.id as ResearchId);

export const GROUPS: { id: GroupId; title: string; tools: ToolDef[] }[] = [
  { id: "utilities", title: "Utilities", tools: TOOL_LIST.filter((t) => t.group === "utilities") },
  { id: "research", title: "Research tools", tools: TOOL_LIST.filter((t) => t.group === "research") },
];

export const WELCOME_TOUR: TourStepDef[] = [
  {
    target: "body",
    placement: "center",
    title: "Tool Utils",
    body: "Twelve tools for library work and thesis research. This tour shows how the app is laid out; each tool has its own instructions and tour.",
  },
  { target: '[data-tour="nav-utilities"]', placement: "right", title: "Utilities", body: "QR codes, barcodes, PDF page organizing and e-signatures. Select one to open it." },
  { target: '[data-tour="nav-research"]', placement: "right", title: "Research tools", body: "Eight calculators for thesis work, from ingredient formulation to ANOVA. Each can show its working and export it as a PDF." },
  { target: '[data-tour="tool-list"]', placement: "top", title: "Tool list", body: "This list repeats the sidebar with a description of each tool. Open a tool to see numbered instructions and a guided tour of its screen." },
  { target: "body", placement: "center", title: "Your data", body: "Files and numbers are processed in your browser. Nothing you enter is uploaded." },
];
