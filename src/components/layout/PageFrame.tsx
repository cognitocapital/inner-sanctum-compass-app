import { cn } from "@/lib/utils";

type PageFrameProps = {
  children: React.ReactNode;
  width?: "reading" | "default" | "wide";
  className?: string;
};

const WIDTH = {
  reading: "max-w-2xl",
  default: "max-w-3xl",
  wide: "max-w-4xl",
};

export const PageFrame = ({ children, width = "default", className }: PageFrameProps) => (
  <div className={cn("mx-auto w-full px-6 lg:px-10 py-8 lg:py-10", WIDTH[width], className)}>
    {children}
  </div>
);

export default PageFrame;
