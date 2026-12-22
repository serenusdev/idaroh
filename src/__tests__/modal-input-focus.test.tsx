// @vitest-environment jsdom

import * as React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Modal } from "@/components/ui/modal";

function FocusProbe({ multiline = false }: { multiline?: boolean }) {
  const [value, setValue] = React.useState("");

  return (
    <Modal isOpen onClose={() => undefined} title="Uji fokus">
      <button type="button">Elemen fokus pertama</button>
      {multiline ? (
        <textarea aria-label="Catatan" value={value} onChange={(event) => setValue(event.target.value)} />
      ) : (
        <input aria-label="Nama" value={value} onChange={(event) => setValue(event.target.value)} />
      )}
    </Modal>
  );
}

describe("modal text-field focus stability", () => {
  it.each([
    ["input", false],
    ["textarea", true],
  ] as const)("keeps the %s DOM node and focus while typing", async (_label, multiline) => {
    const user = userEvent.setup();
    render(<FocusProbe multiline={multiline} />);

    const field = screen.getByRole(multiline ? "textbox" : "textbox", { name: multiline ? "Catatan" : "Nama" });
    field.focus();
    await user.type(field, "abc");

    const currentField = screen.getByRole("textbox", { name: multiline ? "Catatan" : "Nama" });
    expect(currentField).toBe(field);
    expect(currentField).toHaveProperty("value", "abc");
    expect(document.activeElement).toBe(field);
  });
});
