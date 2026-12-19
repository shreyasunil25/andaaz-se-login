ANDAAZ RECIPE EDITOR PAGE

1. Copy the add-recipe folder into src/app/.
2. This creates the route /add-recipe.
3. The upload component should redirect to /add-recipe after the S3 PUT succeeds, passing videoUrl and s3Key query parameters. The included updated upload.tsx does this.

IMPORTANT INTEGRATION NOTE
The supplied code only showed the presigned-URL creation endpoint (/upload) and S3 PUT upload. It did not include a transcription endpoint or its response format. Therefore this page includes the transcription/loading UI and editable timestamp list, but does not invent an API route. Connect the real transcription endpoint when its URL and response schema are available.

The Save (tick) button currently saves the recipe draft to localStorage. It does not persist to a database/backend because no recipe-save endpoint was supplied.
