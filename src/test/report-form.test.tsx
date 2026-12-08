import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReportForm } from "@/components/foundigo/report-form";

describe("ReportForm", () => {
  it("supports selecting a lost report type and advancing", async () => {
    render(<ReportForm initialType={undefined} />);

    const lostButton = screen.getByRole("button", { name: /i lost something/i });
    const foundButton = screen.getByRole("button", { name: /i found something/i });
    expect(lostButton).toHaveAttribute("aria-pressed", "false");
    expect(foundButton).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(lostButton);
    expect(lostButton).toHaveAttribute("aria-pressed", "true");
    expect(foundButton).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    expect(screen.getByText(/step 2 of 5/i)).toBeInTheDocument();
    expect(await screen.findByLabelText(/upload item image/i)).toBeInTheDocument();
  });

  it("supports pre-selecting a found report type from initialType", () => {
    render(<ReportForm initialType="found" />);

    const foundButton = screen.getByRole("button", { name: /i found something/i });
    const lostButton = screen.getByRole("button", { name: /i lost something/i });
    expect(foundButton).toHaveAttribute("aria-pressed", "true");
    expect(lostButton).toHaveAttribute("aria-pressed", "false");
  });

  it("validates required fields across steps before advancing", async () => {
    render(<ReportForm initialType={undefined} />);

    // Step 0 requires report type
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose whether you lost or found an item.",
    );

    // Choose lost -> Step 1 (optional photo) -> Step 2 (item details)
    fireEvent.click(screen.getByRole("button", { name: /i lost something/i }));
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    await screen.findByLabelText(/upload item image/i);

    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    const itemNameInput = await screen.findByLabelText(/item name/i);

    expect(screen.getByText(/step 3 of 5/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Add an item name, category, and description to continue.",
    );

    fireEvent.change(itemNameInput, {
      target: { value: "Navy hoodie" },
    });
    fireEvent.click(screen.getByRole("button", { name: /personal items/i }));
    fireEvent.change(screen.getByLabelText(/description/i), {
      target: { value: "Navy zip hoodie with white drawstrings" },
    });
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));

    // Step 3 requires date and campus location
    await screen.findByLabelText(/campus location/i);
    expect(screen.getByText(/step 4 of 5/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Add the date and campus location to continue.",
    );
  });

  it("rejects invalid image types and oversized files, and previews valid images", async () => {
    render(<ReportForm initialType="lost" />);
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));

    const fileInput = await screen.findByLabelText(/upload item image/i);

    const invalidTypeFile = new File(["pdf"], "notes.pdf", { type: "application/pdf" });
    fireEvent.change(fileInput, { target: { files: [invalidTypeFile] } });
    expect(screen.getByRole("alert")).toHaveTextContent("Please choose a JPG, PNG, or WebP image.");

    const oversizedFile = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "huge.png", {
      type: "image/png",
    });
    fireEvent.change(fileInput, { target: { files: [oversizedFile] } });
    expect(screen.getByRole("alert")).toHaveTextContent("Your image must be smaller than 5 MB.");

    const validImage = new File(["img"], "headphones.webp", { type: "image/webp" });
    fireEvent.change(fileInput, { target: { files: [validImage] } });
    expect(screen.getByAltText(/your item preview/i)).toBeInTheDocument();
    expect(screen.getByText("headphones.webp")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /remove image/i }));
    expect(screen.queryByAltText(/your item preview/i)).not.toBeInTheDocument();

    const corruptImage = new File(["not-a-real-png"], "corrupt.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [corruptImage] } });
    const previewImg = screen.getByAltText(/your item preview/i);
    fireEvent.error(previewImg);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "We couldn’t preview this image file. Please choose another JPG, PNG, or WebP.",
    );
    expect(screen.queryByAltText(/your item preview/i)).not.toBeInTheDocument();
  });

  it("rejects future dates on the when & where step", async () => {
    render(<ReportForm initialType="found" />);
    fireEvent.click(screen.getByRole("button", { name: /continue/i })); // Step 1
    await screen.findByLabelText(/upload item image/i);

    fireEvent.click(screen.getByRole("button", { name: /continue/i })); // Step 2
    const itemNameInput = await screen.findByLabelText(/item name/i);

    fireEvent.change(itemNameInput, {
      target: { value: "Silver water bottle" },
    });
    fireEvent.click(screen.getByRole("button", { name: /accessories/i }));
    fireEvent.change(screen.getByLabelText(/description/i), {
      target: { value: "Insulated bottle left near study carrels" },
    });
    fireEvent.click(screen.getByRole("button", { name: /continue/i })); // Step 3

    const dateInput = await screen.findByLabelText(/^date/i);
    fireEvent.change(dateInput, { target: { value: "2999-12-31" } });
    fireEvent.change(screen.getByLabelText(/campus location/i), {
      target: { value: "Library" },
    });
    const form = screen.getByRole("button", { name: /continue/i }).closest("form");
    expect(form).not.toBeNull();
    fireEvent.submit(form!);

    expect(screen.getByRole("alert")).toHaveTextContent("The item date cannot be in the future.");
  });

  it("keeps private details hidden in draft review and fails closed on submission check", async () => {
    render(<ReportForm initialType="lost" />);
    fireEvent.click(screen.getByRole("button", { name: /continue/i })); // Step 1
    await screen.findByLabelText(/upload item image/i);

    fireEvent.click(screen.getByRole("button", { name: /continue/i })); // Step 2
    const itemNameInput = await screen.findByLabelText(/item name/i);

    fireEvent.change(itemNameInput, {
      target: { value: "Blue backpack" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^bags$/i }));
    fireEvent.change(screen.getByLabelText(/description/i), {
      target: { value: "Canvas backpack with two side pockets" },
    });
    fireEvent.click(screen.getByRole("button", { name: /continue/i })); // Step 3

    const dateInput = await screen.findByLabelText(/^date/i);
    fireEvent.change(dateInput, { target: { value: "2026-01-15" } });
    fireEvent.change(screen.getByLabelText(/campus location/i), {
      target: { value: "Student center" },
    });
    fireEvent.click(screen.getByRole("button", { name: /continue/i })); // Step 4

    const privateInput = await screen.findByLabelText(/private identifying details/i);
    const secretMarker = "SECRET-ENGRAVING-9942";
    fireEvent.change(privateInput, {
      target: { value: secretMarker },
    });

    fireEvent.click(screen.getByRole("button", { name: /review draft/i }));

    const reviewHeading = await screen.findByText(/your draft review/i);
    const reviewSection = reviewHeading.closest(".draft-review");
    expect(reviewSection).not.toBeNull();
    expect(
      within(reviewSection as HTMLElement).getByText(/included privately · hidden from review/i),
    ).toBeInTheDocument();
    expect(within(reviewSection as HTMLElement).queryByText(secretMarker)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /submit report/i }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/your report has not been saved\./i);
  });

  it("requires private identifying details for found reports before reviewing draft", async () => {
    render(<ReportForm initialType="found" />);
    fireEvent.click(screen.getByRole("button", { name: /continue/i })); // Step 1
    await screen.findByLabelText(/upload item image/i);

    fireEvent.click(screen.getByRole("button", { name: /continue/i })); // Step 2
    fireEvent.change(await screen.findByLabelText(/item name/i), {
      target: { value: "Silver keycard" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^accessories$/i }));
    fireEvent.change(screen.getByLabelText(/description/i), {
      target: { value: "Found silver keychain holder on bench" },
    });
    fireEvent.click(screen.getByRole("button", { name: /continue/i })); // Step 3

    fireEvent.change(await screen.findByLabelText(/^date/i), {
      target: { value: "2026-01-15" },
    });
    fireEvent.change(screen.getByLabelText(/campus location/i), {
      target: { value: "Library" },
    });
    fireEvent.click(screen.getByRole("button", { name: /continue/i })); // Step 4

    await screen.findByLabelText(/private identifying details/i);
    fireEvent.click(screen.getByRole("button", { name: /review draft/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      /found reports require private identifying/i,
    );
    expect(screen.queryByText(/your draft review/i)).not.toBeInTheDocument();
  });
});
