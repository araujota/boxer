import { z } from "zod";
import { getAllImages } from "../lima/images.js";
import { formatToolError } from "../utils/errors.js";

export const boxerListImagesSchema = z.object({
  distro: z.string().optional().describe("Filter by distro name (e.g. debian, ubuntu)"),
});

type BoxerListImagesInput = z.infer<typeof boxerListImagesSchema>;

export async function boxerListImages(input: BoxerListImagesInput) {
  try {
    let images = getAllImages();

    if (input.distro) {
      const distroFilter = input.distro.toLowerCase();
      images = images.filter((i) => i.distro === distroFilter);
    }

    if (images.length === 0) {
      const suffix = input.distro ? ` for distro "${input.distro}"` : "";
      return {
        content: [
          {
            type: "text" as const,
            text: `No built-in images found${suffix}.`,
          },
        ],
      };
    }

    const lines = images.map((img) => {
      const archs = img.images.map((i) => i.arch).join(", ");
      return `- ${img.distro} ${img.version} (${archs})`;
    });

    const text = [
      "## Built-in Images",
      "",
      ...lines,
      "",
      "You can also use `customImageUrl` in boxer_create or boxer_configure to use any cloud image URL.",
    ].join("\n");

    return {
      content: [{ type: "text" as const, text }],
    };
  } catch (error) {
    return formatToolError(error);
  }
}
