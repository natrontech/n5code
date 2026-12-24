import { create } from "zustand";

export interface Picture {
  readonly file: File;
  readonly url: string;
}

/** A place in N5 somebody pointed at. */
export interface Spot {
  readonly id: string;
  /** The text people see on it. */
  readonly label: string;
  /** Where the agent finds it: page, size, and the way to it through the page. */
  readonly details: string;
}

interface Report {
  readonly pictures: ReadonlyArray<Picture>;
  readonly spots: ReadonlyArray<Spot>;
  /** `go`: N5 works as usual until the person is at the right place. `pick`: the next click points. */
  readonly pointing: "off" | "go" | "pick";
}

/** What a report has besides its text. Kept outside the page, which goes away to point at another. */
export const useReport = create<Report>()(() => ({ pictures: [], spots: [], pointing: "off" }));

export function addPictures(files: ReadonlyArray<File>) {
  const added = files.map((file) => ({ file, url: URL.createObjectURL(file) }));
  useReport.setState(({ pictures }) => ({ pictures: [...pictures, ...added] }));
}

export function removePicture(picture: Picture) {
  URL.revokeObjectURL(picture.url);
  useReport.setState(({ pictures }) => ({
    pictures: pictures.filter((other) => other !== picture),
  }));
}

export function clearReport() {
  for (const { url } of useReport.getState().pictures) URL.revokeObjectURL(url);
  useReport.setState({ pictures: [], spots: [] });
}
