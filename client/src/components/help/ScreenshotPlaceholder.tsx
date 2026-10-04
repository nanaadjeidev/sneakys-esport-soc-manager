interface Props {
  caption: string;
  screenshotNumber?: number;
}

const ScreenshotPlaceholder = ({ caption, screenshotNumber }: Props) => (
  <div className="my-4 rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-600 bg-gray-100/50 dark:bg-gray-800/50 flex flex-col items-center justify-center p-8 gap-3 select-none">
    {screenshotNumber !== undefined && (
      <span className="text-2xl font-bold text-indigo-500 dark:text-indigo-400">
        #{screenshotNumber}
      </span>
    )}
    <svg className="w-10 h-10 text-gray-400 dark:text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
        d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
    <p className="text-sm text-gray-500 dark:text-gray-400 text-center font-medium">{caption}</p>
  </div>
);

export default ScreenshotPlaceholder;
