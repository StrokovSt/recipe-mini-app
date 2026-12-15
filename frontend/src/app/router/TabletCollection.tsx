import { HomePage } from "@/pages/HomePage";
import { TabletRecipe } from "@/pages/RecipePage";

export default function TabletCollection() {
    return <HomePage reader={TabletRecipe} />;
}
