import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { FavoriteButton, readIds } from "./favorite-button";

const id = "11b06360-7bcb-4b9e-bde1-8225cf085301";

afterEach(() => localStorage.clear());

test("a favorite survives remount and can be removed", () => {
  const button = () => screen.getByRole("button", { name: "Favorite Coat" });
  const first = render(<FavoriteButton id={id} name="Coat" compact />);
  fireEvent.click(button());
  first.unmount();
  render(<FavoriteButton id={id} name="Coat" />);
  expect(button().getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(button());
  expect(button().getAttribute("aria-pressed")).toBe("false");
});

test("damaged or duplicate storage entries do not break product cards", () => {
  expect(readIds("{")).toEqual([]);
  expect(readIds(JSON.stringify([id, id, 42, "wrong"]))).toEqual([id]);
});
