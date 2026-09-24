// esbuild loads .css as text so styles can be bundled as strings.
declare module "*.css" {
    const css: string;
    export default css;
}

