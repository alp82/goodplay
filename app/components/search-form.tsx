import { Form } from "react-router";

export function SearchForm({ text = "" }: { text?: string }) {
  return (
    <search>
      <Form action="/games" className="search-form">
        <label htmlFor="search">Search for a game</label>
        <input id="search" type="search" name="q" defaultValue={text} maxLength={100} />
        <button type="submit">Search</button>
      </Form>
    </search>
  );
}
