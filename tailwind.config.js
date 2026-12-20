/** @type {import('tailwindcss').Config} */
module.exports = {
    darkMode: 'class',
    content: [
        './index.html',
        './js/**/*.js'
    ],
    theme: {
        extend: {
            fontFamily: {
                sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif']
            },
            colors: {
                padel: {
                    court: '#0f2942',
                    dark: '#091929',
                    card: '#132f4c',
                    accent: '#a3e635',
                    accentHover: '#84cc16',
                    line: '#38bdf8'
                }
            }
        }
    },
    plugins: []
};
