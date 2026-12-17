import {
  ArrowLeftRight,
  Box,
  BrickWall,
  Building2,
  Cable,
  CircleGauge,
  DoorClosed,
  Droplets,
  Fan,
  Fence,
  Funnel,
  Grid2X2,
  Grid3X3,
  Heater,
  Layers,
  Lightbulb,
  MapPinned,
  PanelsTopLeft,
  Radio,
  ShowerHead,
  SlidersVertical,
  Sofa,
  SquareDashed,
  StairsArrowUpRight,
  Table2,
  Toilet,
  Waves,
  Wind,
} from "lucide-react";

function symbol(path: string) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}

const icons: Record<string, React.ReactElement> = {
  IfcSpace: symbol("M9 21H3V3H21V21H15M3 11H9M14 3V11H21"),
  IfcWall: <BrickWall />,
  IfcWallStandardCase: <BrickWall />,
  IfcDoor: <DoorClosed />,
  IfcWindow: <Grid2X2 />,
  IfcSlab: symbol("M2 10L12 5L22 10V14L12 19L2 14ZM2 10L12 15L22 10M12 15V19"),
  IfcRoof: symbol("M2 15L12 6L22 15M5 13V18H19V13M17 10V6H20V13"),
  IfcFurniture: <Sofa />,
  IfcFurnishingElement: <Sofa />,
  IfcSystemFurnitureElement: <Table2 />,
  IfcColumn: symbol("M5 3H19M8 3V21M16 3V21M5 21H19"),
  IfcBeam: symbol("M4 4H20V8H14V16H20V20H4V16H10V8H4Z"),
  IfcStair: <StairsArrowUpRight />,
  IfcStairFlight: symbol("M2 19H7V14H12V9H17V4H22M9 22L22 9"),
  IfcSite: <MapPinned />,
  IfcBuilding: <Building2 />,
  IfcBuildingStorey: <Layers />,
  IfcSpatialZone: <PanelsTopLeft />,
  IfcChimney: symbol("M7 20V8H17V20M5 20H19M6 8V5H18V8Z"),
  IfcGrid: <Grid3X3 />,
  IfcOpeningElement: <SquareDashed />,
  IfcCurtainWall: symbol("M2 4H22V20H2ZM9 4V20M15 4V20M2 10H22"),
  IfcMember: symbol("M3 17L17 3L21 7L7 21ZM7 13L11 17M13 7L17 11"),
  IfcPlate: symbol("M2 13L14 5L22 11L10 19ZM6 13H6.1M14 8H14.1M18 11H18.1M10 16H10.1"),
  IfcRailing: <Fence />,
  IfcCovering: symbol("M2 7H22V12H2ZM4 17L9 12M10 17L15 12M16 17L21 12"),
  IfcFooting: symbol("M9 3V14H3V20H21V14H15V3M9 14H15"),
  IfcDistributionPort: <Cable />,
  IfcFlowMeter: <CircleGauge />,
  IfcFlowTerminal: symbol("M3 4H21V9H3ZM7 13L4 19M12 13V21M17 13L20 19"),
  IfcHumidifier: <Droplets />,
  IfcInterceptor: symbol("M2 7H7V17H17V7H22M4 12H20M10 5V9M14 5V9"),
  IfcLightFixture: <Lightbulb />,
  IfcPipeFitting: symbol("M3 4H10Q20 4 20 14V21H14V14Q14 10 10 10H3ZM6 3V11M13 18H21"),
  IfcPipeSegment: symbol("M5 8H19M5 16H19M2 6H5V18H2ZM19 6H22V18H19Z"),
  IfcPump: symbol("M3 12A8 8 0 1 0 19 12A8 8 0 1 0 3 12M11 4H22V9H19M9 9L14 12L9 15Z"),
  IfcSanitaryTerminal: <Toilet />,
  IfcSpaceHeater: <Heater />,
  IfcTank: symbol("M5 7C5 2 19 2 19 7V17C19 22 5 22 5 17ZM5 7C5 11 19 11 19 7"),
  IfcUnitaryEquipment: symbol(
    "M2 5H22V19H2ZM15 5V19M5 12A3.5 3.5 0 1 0 12 12A3.5 3.5 0 1 0 5 12M18 9H19M18 12H19",
  ),
  IfcValve: symbol("M3 8L21 19V8L3 19ZM12 13V4M8 4H16"),
  IfcWasteTerminal: symbol("M3 4H21L15 13V20H9V13ZM6 9H18"),
  IfcAirTerminal: <Wind />,
  IfcAirToAirHeatRecovery: <ArrowLeftRight />,
  IfcCoil: <Waves />,
  IfcDamper: <SlidersVertical />,
  IfcDuctFitting: symbol("M3 3H9V10H21V17H3ZM3 7H9M16 10V17"),
  IfcDuctSegment: symbol("M2 8L14 3L22 6V16L10 21L2 18ZM2 8L10 11V21M10 11L22 6"),
  IfcDuctSilencer: symbol("M2 6H22V18H2ZM6 9V15M10 9V15M14 9V15M18 9V15"),
  IfcFan: <Fan />,
  IfcFilter: <Funnel />,
  IfcFireSuppressionTerminal: <ShowerHead />,
  IfcSensor: <Radio />,
};

export function classIcon(type: string) {
  return icons[type] ?? <Box />;
}
