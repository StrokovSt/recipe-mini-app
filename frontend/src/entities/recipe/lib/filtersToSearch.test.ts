import { describe, expect, it } from "vitest";

import { filtersToSearch } from "./filtersToSearch";

describe("filtersToSearch", () => {
    it("пустые фильтры — пустой адрес", () => {
        expect(filtersToSearch({}).toString()).toBe("");
    });

    it("поиск, категория и несколько тегов", () => {
        expect(filtersToSearch({ search: "суп", categoryId: "c1", tagIds: ["t1", "t2"] }).toString())
            .toBe("search=%D1%81%D1%83%D0%BF&category=c1&tag=t1&tag=t2");
    });
});
